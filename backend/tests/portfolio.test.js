import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import Stock from '../src/models/Stock.js';
import { rupeesToPaise } from '../src/utils/money.js';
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
  await Stock.updateOne(
    { symbol: 'TCS', exchange: 'NSE' },
    { $set: { currentPricePaise: rupeesToPaise(3200), lastUpdated: new Date() } }
  );
});

describe('Portfolio Hydration, Unrealized P&L & Reconstructed Performance', () => {
  it('returns honest empty performance history before trades, then reconstructs checkpoints from actual ledger trades', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Portfolio Learner',
      email: 'portfolio@tradeverse.in',
      password: 'password123',
    });
    const token = reg.body.token;

    // Frontend hydration endpoints
    const [walletRes, portfolioRes, ordersRes, watchlistRes, initialPerfRes] = await Promise.all([
      request(app).get('/api/wallet').set('Authorization', `Bearer ${token}`),
      request(app).get('/api/portfolio').set('Authorization', `Bearer ${token}`),
      request(app).get('/api/orders').set('Authorization', `Bearer ${token}`),
      request(app).get('/api/watchlist').set('Authorization', `Bearer ${token}`),
      request(app).get('/api/portfolio/performance?range=3M').set('Authorization', `Bearer ${token}`),
    ]);

    expect(walletRes.body.wallet.availableBalance).toBe(1000000);
    expect(portfolioRes.body.holdings).toEqual([]);
    expect(ordersRes.body.orders).toEqual([]);
    expect(watchlistRes.body.items).toEqual([]);

    // No fabricated linear curve when no historical trades exist
    expect(initialPerfRes.status).toBe(200);
    expect(initialPerfRes.body.historyAvailable).toBe(false);
    expect(initialPerfRes.body.isApproximate).toBe(false);
    expect(initialPerfRes.body.valuationBasis).toBe('NO_TRADE_HISTORY');
    expect(initialPerfRes.body.series).toEqual([]);

    // Buy 10 TCS NSE @ 3200
    await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        symbol: 'TCS',
        exchange: 'NSE',
        side: 'BUY',
        orderType: 'MARKET',
        quantity: 10,
      });

    // Update simulated price to 3350 -> unrealized P&L = +1500
    await Stock.updateOne(
      { symbol: 'TCS', exchange: 'NSE' },
      { $set: { currentPricePaise: rupeesToPaise(3350), lastUpdated: new Date() } }
    );

    const pAfter = await request(app)
      .get('/api/portfolio/holdings')
      .set('Authorization', `Bearer ${token}`);
    expect(pAfter.status).toBe(200);
    expect(pAfter.body.holdings[0].unrealizedPnL).toBe(1500);
    expect(pAfter.body.summary.totalPortfolioValue).toBe(1001500);
    expect(pAfter.body.summary.returnPercent).toBe(0.15);

    const perf = await request(app)
      .get('/api/portfolio/performance?range=3M')
      .set('Authorization', `Bearer ${token}`);
    expect(perf.status).toBe(200);
    expect(perf.body.range).toBe('3M');
    expect(perf.body.historyAvailable).toBe(true);
    expect(perf.body.isApproximate).toBe(true);
    expect(perf.body.valuationBasis).toBe('APPROXIMATE_TRANSACTION_RECONSTRUCTION');
    expect(perf.body.disclaimer).toMatch(/approximate/i);

    // Start (1000000), approximate trade checkpoint (1000000), Now (1001500)
    expect(perf.body.series).toHaveLength(3);
    expect(perf.body.series[0].value).toBe(1000000);
    expect(perf.body.series[1].isApproximate).toBe(true);
    expect(perf.body.series[1].valuationBasis).toBe('TRANSACTION_EXECUTION_PRICE');
    expect(perf.body.series[2].isApproximate).toBe(false);
    expect(perf.body.series[2].valuationBasis).toBe('CURRENT_MARKET_PRICE');
    expect(perf.body.series[perf.body.series.length - 1].value).toBe(1001500);
  });
});
