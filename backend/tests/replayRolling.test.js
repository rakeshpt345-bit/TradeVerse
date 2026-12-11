import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import rollingSimulationEngine from '../src/market-data/rolling/rollingSimulationEngine.js';
import Stock from '../src/models/Stock.js';
import { clearUserCollections, startReplicaSetMongo } from './testHarness.js';

let mongo;
let app;

beforeAll(async () => {
  mongo = await startReplicaSetMongo();
  app = createApp({ authRateMax: 100, apiRateMax: 500 });
});

afterAll(async () => {
  if (mongo) await mongo.stop();
});

beforeEach(async () => {
  await clearUserCollections();
  rollingSimulationEngine.reset();
  await Stock.updateMany({}, { $set: { lastUpdated: new Date(), marketStatus: 'OPEN' } });
});

describe('Phase 4 & 5: Historical Market Replay & Rolling 30-Day-Offset Simulation', () => {
  it('enforces replay ownership, blocks future candle leakage, and isolates replay trading from normal portfolio', async () => {
    const regA = await request(app).post('/api/auth/register').send({
      name: 'Replay User A',
      email: 'replayerA@tradeverse.in',
      password: 'password123',
    });
    const regB = await request(app).post('/api/auth/register').send({
      name: 'Replay User B',
      email: 'replayerB@tradeverse.in',
      password: 'password123',
    });
    const tokenA = regA.body.token;
    const tokenB = regB.body.token;

    // Create replay session for RELIANCE
    const created = await request(app)
      .post('/api/replay/sessions')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ symbol: 'RELIANCE', exchange: 'NSE', timeframe: '5m', totalCandles: 30 });
    expect(created.status).toBe(201);
    expect(created.body.futureCandlesExposed).toBe(false);
    expect(created.body.candles).toHaveLength(1);
    expect(created.body.session.currentIndex).toBe(0);
    expect(created.body.session.wallet.availableBalance).toBe(1000000);
    expect(created.body.session.wallet.isolatedFromMainPortfolio).toBe(true);

    const sessionId = created.body.session.id;

    // Ownership isolation check
    const intruderRes = await request(app)
      .get(`/api/replay/sessions/${sessionId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(intruderRes.status).toBe(403);

    // Step twice -> only 3 visible candles exposed
    await request(app)
      .post(`/api/replay/sessions/${sessionId}/play`)
      .set('Authorization', `Bearer ${tokenA}`);
    await request(app)
      .post(`/api/replay/sessions/${sessionId}/speed`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ speed: 10 });
    const stepRes = await request(app)
      .post(`/api/replay/sessions/${sessionId}/step`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(stepRes.status).toBe(200);
    expect(stepRes.body.candles).toHaveLength(2);
    expect(stepRes.body.session.speed).toBe(10);

    // Place a MARKET BUY inside Replay
    const buyPrice = stepRes.body.currentCandle.close;
    const replayBuy = await request(app)
      .post(`/api/replay/sessions/${sessionId}/orders`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ side: 'BUY', orderType: 'MARKET', quantity: 5, idempotencyKey: 'rp-buy-1' });
    expect(replayBuy.status).toBe(201);
    expect(replayBuy.body.order.status).toBe('EXECUTED');
    expect(replayBuy.body.order.executionPrice).toBe(buyPrice);
    expect(replayBuy.body.session.positions).toHaveLength(1);
    expect(replayBuy.body.session.wallet.availableBalance).toBeLessThan(1000000);

    // Verify normal main wallet & holdings remain completely untouched!
    const mainWallet = await request(app)
      .get('/api/wallet')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(mainWallet.body.wallet.availableBalance).toBe(1000000);
    const mainPortfolio = await request(app)
      .get('/api/portfolio')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(mainPortfolio.body.holdings).toHaveLength(0);

    // Place a pending LIMIT BUY far below market and cancel it
    const pendingBuy = await request(app)
      .post(`/api/replay/sessions/${sessionId}/orders`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        side: 'BUY',
        orderType: 'LIMIT',
        quantity: 2,
        limitPrice: 100,
        idempotencyKey: 'rp-lim-1',
      });
    expect(pendingBuy.status).toBe(201);
    expect(pendingBuy.body.order.status).toBe('PENDING');
    expect(pendingBuy.body.session.wallet.reservedBalance).toBe(200);

    const cancelled = await request(app)
      .patch(`/api/replay/sessions/${sessionId}/orders/${pendingBuy.body.order.id}/cancel`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.order.status).toBe('CANCELLED');
    expect(cancelled.body.session.wallet.reservedBalance).toBe(0);

    // Seek timeline & pause/resume
    const seeked = await request(app)
      .post(`/api/replay/sessions/${sessionId}/seek`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ index: 12 });
    expect(seeked.status).toBe(200);
    expect(seeked.body.candles).toHaveLength(13);
    expect(seeked.body.session.currentIndex).toBe(12);

    // Restart resets replay clock & replay wallet back to 10L
    const restarted = await request(app)
      .post(`/api/replay/sessions/${sessionId}/restart`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(restarted.status).toBe(200);
    expect(restarted.body.session.currentIndex).toBe(0);
    expect(restarted.body.candles).toHaveLength(1);
    expect(restarted.body.session.wallet.availableBalance).toBe(1000000);
    expect(restarted.body.session.positions).toHaveLength(0);

    // Support selecting NIFTY50 & SENSEX in replay
    const niftyReplay = await request(app)
      .post('/api/replay/sessions')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ symbol: 'NIFTY 50', timeframe: '5m' });
    expect(niftyReplay.status).toBe(201);
    expect(niftyReplay.body.session.symbol).toBe('NIFTY50');
    expect(niftyReplay.body.session.instrumentKind).toBe('INDEX');
  });

  it('provides rolling 30-day-offset synthetic simulation with pause/resume and timeline offset', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Rolling Tester',
      email: 'rolling@tradeverse.in',
      password: 'password123',
    });
    const token = reg.body.token;

    const statusRes = await request(app).get('/api/rolling/status');
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.rolling.offsetDays).toBe(30);
    expect(statusRes.body.rolling.sourceType).toBe('SYNTHETIC_SAMPLE');
    const refMs = Date.parse(statusRes.body.rolling.referenceTimestamp);
    const simMs = Date.parse(statusRes.body.rolling.simulatedTimestamp);
    expect(Math.round((refMs - simMs) / (24 * 60 * 60 * 1000))).toBe(30);

    const quotesRes = await request(app).get('/api/rolling/quotes?query=RELIANCE');
    expect(quotesRes.status).toBe(200);
    expect(quotesRes.body.quotes[0].symbol).toBe('RELIANCE');
    expect(quotesRes.body.quotes[0].offsetDays).toBe(30);

    const candlesRes = await request(app).get('/api/rolling/candles/NIFTY50?timeframe=30m');
    expect(candlesRes.status).toBe(200);
    expect(candlesRes.body.candles.length).toBeGreaterThan(20);

    const pauseRes = await request(app)
      .post('/api/rolling/pause')
      .set('Authorization', `Bearer ${token}`);
    expect(pauseRes.status).toBe(200);
    expect(pauseRes.body.rolling.paused).toBe(true);

    const pausedStep = await request(app)
      .post('/api/rolling/step')
      .set('Authorization', `Bearer ${token}`);
    expect(pausedStep.body.skipped).toBe(true);

    const resumeRes = await request(app)
      .post('/api/rolling/resume')
      .set('Authorization', `Bearer ${token}`);
    expect(resumeRes.body.rolling.paused).toBe(false);

    const activeStep = await request(app)
      .post('/api/rolling/step')
      .set('Authorization', `Bearer ${token}`);
    expect(activeStep.body.skipped).toBe(false);
    expect(activeStep.body.rolling.tickCount).toBe(1);
  });
});
