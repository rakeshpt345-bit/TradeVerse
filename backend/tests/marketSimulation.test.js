import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import {
  assertExchangeDataActivationAllowed,
  evaluateDataEligibility,
} from '../src/market-data/policy/dataEligibilityService.js';
import { LicensedMarketDataProvider } from '../src/market-data/providers/LicensedMarketDataProvider.js';
import {
  generateDeterministicOhlcCandles,
  SUPPORTED_OHLC_TIMEFRAMES,
} from '../src/market-data/services/historicalCandleEngine.js';
import marketClockService from '../src/market-data/services/marketClockService.js';
import { validateCandleSeries } from '../src/market-data/ingestion/dataValidator.js';
import Stock from '../src/models/Stock.js';
import {
  getSimulationJobMetrics,
  runMarketSimulationStep,
} from '../src/jobs/marketSimulation.job.js';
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
  marketClockService.reset();
  await Stock.updateMany({}, { $set: { lastUpdated: new Date(), marketStatus: 'OPEN' } });
});

describe('Phase 1-3: Synthetic Market Catalog, Eligibility Gate, Clock & 30m OHLC', () => {
  it('blocks licensed exchange activation when formal authorization metadata is absent', async () => {
    const report = evaluateDataEligibility({
      EXCHANGE_DATA_ENABLED: true,
      EXCHANGE_DATA_LICENSE_STATUS: 'not_approved',
    });
    expect(report.allowed).toBe(false);
    expect(report.activeMode).toBe('SIMULATED');

    // Even if EXCHANGE_DATA_ENABLED=true and LICENSE_STATUS=approved, missing vendor/exchange approval fails
    expect(() =>
      assertExchangeDataActivationAllowed({
        EXCHANGE_DATA_ENABLED: true,
        EXCHANGE_DATA_LICENSE_STATUS: 'approved',
        MARKET_DATA_API_KEY: 'dummy-key',
      })
    ).toThrow(/EXCHANGE_DATA_DISABLED|cannot be activated/i);

    const licensed = new LicensedMarketDataProvider({ EXCHANGE_DATA_ENABLED: true });
    await expect(licensed.getStocks()).rejects.toThrow();

    const eligibilityRes = await request(app).get('/api/market/eligibility');
    expect(eligibilityRes.status).toBe(200);
    expect(eligibilityRes.body.eligibility.allowed).toBe(false);
    expect(eligibilityRes.body.eligibility.exchangeDataEnabled).toBe(false);
  });

  it('seeds 60 synthetic stocks (120 NSE/BSE listings) and exposes NIFTY50, SENSEX & BANKNIFTY', async () => {
    const stocksRes = await request(app).get('/api/market/stocks');
    expect(stocksRes.status).toBe(200);
    expect(stocksRes.body.source).toBe('SIMULATED');
    expect(stocksRes.body.sourceType).toBe('SYNTHETIC_SAMPLE');
    expect(stocksRes.body.stocks.length).toBeGreaterThanOrEqual(50);

    const listingCount = await Stock.countDocuments();
    expect(listingCount).toBe(stocksRes.body.stocks.length * 2);

    const idxRes = await request(app).get('/api/market/indices');
    expect(idxRes.status).toBe(200);
    const ids = idxRes.body.indices.map((i) => i.id);
    expect(ids).toEqual(expect.arrayContaining(['SENSEX', 'NIFTY50', 'BANKNIFTY']));

    const bankNiftyRes = await request(app).get('/api/market/indices/BANKNIFTY');
    expect(bankNiftyRes.status).toBe(200);
    expect(bankNiftyRes.body.index.id).toBe('BANKNIFTY');
    expect(bankNiftyRes.body.index.exchange).toBe('NSE');
  });

  it('generates deterministic, OHLC-valid, non-duplicate candles across all supported timeframes including 30m', async () => {
    const fixedAnchor = 1765200000000;
    for (const tf of SUPPORTED_OHLC_TIMEFRAMES) {
      const a = generateDeterministicOhlcCandles({
        symbol: 'RELIANCE:NSE',
        timeframe: tf,
        anchorPrice: 1548.75,
        anchorTimeMs: fixedAnchor,
      });
      const b = generateDeterministicOhlcCandles({
        symbol: 'RELIANCE:NSE',
        timeframe: tf,
        anchorPrice: 1548.75,
        anchorTimeMs: fixedAnchor,
      });
      expect(a).toEqual(b);
      expect(() => validateCandleSeries(a)).not.toThrow();
    }

    const api30m = await request(app).get('/api/market/stocks/RELIANCE/candles?timeframe=30m');
    expect(api30m.status).toBe(200);
    expect(api30m.body.timeframe).toBe('30m');
    expect(api30m.body.candles.length).toBeGreaterThan(20);
  });

  it('controls centralized Asia/Kolkata simulation clock and respects pause/resume & speed', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Clock Tester',
      email: 'clock@tradeverse.in',
      password: 'password123',
    });
    const token = reg.body.token;

    const clockRes = await request(app).get('/api/market/clock');
    expect(clockRes.status).toBe(200);
    expect(clockRes.body.clock.timezone).toBe('Asia/Kolkata');
    expect(clockRes.body.clock.isRealExchangeStatus).toBe(false);

    const speedRes = await request(app)
      .post('/api/market/clock/speed')
      .set('Authorization', `Bearer ${token}`)
      .send({ speed: 5 });
    expect(speedRes.status).toBe(200);
    expect(speedRes.body.clock.speed).toBe(5);

    const pauseRes = await request(app)
      .post('/api/market/clock/pause')
      .set('Authorization', `Bearer ${token}`);
    expect(pauseRes.status).toBe(200);
    expect(pauseRes.body.clock.paused).toBe(true);
    expect(pauseRes.body.clock.marketStatus).toBe('PAUSED');

    const skippedStep = await runMarketSimulationStep();
    expect(skippedStep.skipped).toBe(true);

    const resumeRes = await request(app)
      .post('/api/market/clock/resume')
      .set('Authorization', `Bearer ${token}`);
    expect(resumeRes.status).toBe(200);
    expect(resumeRes.body.clock.paused).toBe(false);

    const activeStep = await runMarketSimulationStep();
    expect(activeStep.stockUpdates.length).toBeGreaterThanOrEqual(100);
    expect(activeStep.clock.tickCount).toBe(1);
  });

  it('persists all stock updates via a single bulkWrite, records tick timing, and suppresses clock/socket updates on DB error', async () => {
    const bulkSpy = vi.spyOn(Stock, 'bulkWrite');

    const step = await runMarketSimulationStep();
    expect(step.error).toBeUndefined();
    expect(bulkSpy).toHaveBeenCalledTimes(1);
    expect(step.persistedCount).toBeGreaterThanOrEqual(100);
    expect(typeof step.durationMs).toBe('number');
    expect(getSimulationJobMetrics().consecutiveErrors).toBe(0);

    bulkSpy.mockRejectedValueOnce(new Error('Simulated DB write failure'));
    const failedStep = await runMarketSimulationStep();
    expect(failedStep.error).toBe(true);
    expect(marketClockService.tickCount).toBe(1);
    expect(getSimulationJobMetrics().consecutiveErrors).toBe(1);

    bulkSpy.mockRestore();
  });

  it('isolates high-frequency market-read limits from strict login brute-force and general API limits', async () => {
    const isolatedApp = createApp({
      authRateMax: 2,
      marketReadRateMax: 10,
      apiRateMax: 3,
      tradeWriteRateMax: 4,
    });

    // 6 market-read GET calls stay well within marketReadRateMax=10 and do NOT consume auth or API quotas
    for (let i = 0; i < 6; i += 1) {
      const mktRes = await request(isolatedApp).get('/api/market/indices');
      expect(mktRes.status).toBe(200);
    }

    // Strict auth brute-force protection still triggers on the 3rd attempt when authRateMax=2
    await request(isolatedApp).post('/api/auth/login').send({
      email: 'unknown@tradeverse.in',
      password: 'password123',
    });
    await request(isolatedApp).post('/api/auth/login').send({
      email: 'unknown@tradeverse.in',
      password: 'password123',
    });
    const thirdLogin = await request(isolatedApp).post('/api/auth/login').send({
      email: 'unknown@tradeverse.in',
      password: 'password123',
    });
    expect(thirdLogin.status).toBe(429);
    expect(thirdLogin.body.code).toBe('RATE_LIMITED');
    expect(thirdLogin.body.scope).toBe('AUTH');
    expect(Number(thirdLogin.headers['retry-after'])).toBeGreaterThan(0);

    // Market read still succeeds because AUTH & MARKET_READ buckets are completely separated
    const afterAuthLimitMarket = await request(isolatedApp).get('/api/market/stocks');
    expect(afterAuthLimitMarket.status).toBe(200);

    // Exhaust MARKET_READ bucket specifically and confirm distinct scope='MARKET_READ' 429 response
    const narrowReadApp = createApp({
      authRateMax: 2,
      marketReadRateMax: 2,
      apiRateMax: 50,
    });
    expect((await request(narrowReadApp).get('/api/market/indices')).status).toBe(200);
    expect((await request(narrowReadApp).get('/api/market/stocks')).status).toBe(200);
    const marketReadBlocked = await request(narrowReadApp).get('/api/market/indices/NIFTY50');
    expect(marketReadBlocked.status).toBe(429);
    expect(marketReadBlocked.body.code).toBe('RATE_LIMITED');
    expect(marketReadBlocked.body.scope).toBe('MARKET_READ');
    expect(Number(marketReadBlocked.headers['retry-after'])).toBeGreaterThan(0);

    // Confirm AUTH still works independently of exhausted MARKET_READ bucket
    const loginAttempt = await request(narrowReadApp).post('/api/auth/login').send({
      email: 'independent@tradeverse.in',
      password: 'password123',
    });
    expect(loginAttempt.status).toBe(401);
  });
});
