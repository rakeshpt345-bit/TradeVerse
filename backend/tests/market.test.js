import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import Stock from '../src/models/Stock.js';
import { assertFreshMarketQuote } from '../src/services/marketData.service.js';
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
  await Stock.updateMany({}, { $set: { lastUpdated: new Date(), marketStatus: 'OPEN' } });
});

describe('Market Data APIs, Invalid Symbols & Quote Validation', () => {
  it('returns simulated indices, filtered stocks, stock details, and chart candles', async () => {
    const idxRes = await request(app).get('/api/market/indices');
    expect(idxRes.status).toBe(200);
    expect(idxRes.body.source).toBe('SIMULATED');
    expect(idxRes.body.indices.length).toBeGreaterThanOrEqual(2);

    const stocksRes = await request(app).get('/api/market/stocks?exchange=NSE&sector=IT%20Services');
    expect(stocksRes.status).toBe(200);
    expect(stocksRes.body.source).toBe('SIMULATED');
    expect(stocksRes.body.stocks.every((s) => s.sector === 'IT Services')).toBe(true);

    const searchRes = await request(app).get('/api/market/stocks?query=Reliance');
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.stocks[0].symbol).toBe('RELIANCE');

    const detailRes = await request(app).get('/api/market/stocks/RELIANCE?exchange=BSE');
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.stock.symbol).toBe('RELIANCE');
    expect(detailRes.body.stock.activeExchange).toBe('BSE');
    expect(Array.isArray(detailRes.body.stock.candles)).toBe(true);

    const candlesRes = await request(app).get('/api/market/stocks/RELIANCE/candles?timeframe=1D');
    expect(candlesRes.status).toBe(200);
    expect(candlesRes.body.candles.length).toBeGreaterThan(10);
    const firstCandle = candlesRes.body.candles[0];
    expect(typeof firstCandle.time).toBe('number');
    expect(typeof firstCandle.open).toBe('number');
    expect(typeof firstCandle.close).toBe('number');
  });

  it('returns 404 STOCK_NOT_FOUND for invalid symbols without fallback', async () => {
    const res = await request(app).get('/api/market/stocks/NOTAREALSTOCK?exchange=NSE');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.code).toBe('STOCK_NOT_FOUND');
  });

  it('returns index details and historical candles for NIFTY50 & SENSEX and 404 for unknown index', async () => {
    const niftyRes = await request(app).get('/api/market/indices/NIFTY50');
    expect(niftyRes.status).toBe(200);
    expect(niftyRes.body.index.id).toBe('NIFTY50');
    expect(niftyRes.body.index.name).toBe('NIFTY 50');
    expect(niftyRes.body.index.exchange).toBe('NSE');
    expect(Array.isArray(niftyRes.body.index.candles)).toBe(true);

    const sensexRes = await request(app).get('/api/market/indices/SENSEX');
    expect(sensexRes.status).toBe(200);
    expect(sensexRes.body.index.id).toBe('SENSEX');
    expect(sensexRes.body.index.exchange).toBe('BSE');

    const candle6M = await request(app).get('/api/market/indices/NIFTY50/candles?timeframe=6M');
    expect(candle6M.status).toBe(200);
    expect(candle6M.body.source).toBe('SIMULATED');
    expect(candle6M.body.candles.length).toBeGreaterThan(20);

    const candle5Y = await request(app).get('/api/market/indices/SENSEX/candles?timeframe=5Y');
    expect(candle5Y.status).toBe(200);
    expect(candle5Y.body.candles.length).toBeGreaterThan(20);

    const unknownIdx = await request(app).get('/api/market/indices/BADINDEX');
    expect(unknownIdx.status).toBe(404);
    expect(unknownIdx.body.code).toBe('INDEX_NOT_FOUND');
  });

  it('validates all assertFreshMarketQuote() conditions strictly', () => {
    const baseQuote = {
      symbol: 'RELIANCE',
      exchange: 'NSE',
      marketStatus: 'OPEN',
      currentPricePaise: 150000,
      lastUpdated: new Date(),
    };

    // Valid fresh quote passes
    expect(() => assertFreshMarketQuote(baseQuote)).not.toThrow();

    // Small clock skew within tolerance (+2s) passes
    expect(() =>
      assertFreshMarketQuote({ ...baseQuote, lastUpdated: new Date(Date.now() + 2000) })
    ).not.toThrow();

    // Missing timestamp
    expect(() =>
      assertFreshMarketQuote({ ...baseQuote, lastUpdated: null })
    ).toThrow(/missing/i);
    expect(() =>
      assertFreshMarketQuote({ ...baseQuote, lastUpdated: undefined })
    ).toThrow(/missing/i);

    // Invalid timestamp
    expect(() =>
      assertFreshMarketQuote({ ...baseQuote, lastUpdated: 'not-a-date' })
    ).toThrow(/invalid/i);

    // Future timestamp beyond tolerance (>5s)
    expect(() =>
      assertFreshMarketQuote({ ...baseQuote, lastUpdated: new Date(Date.now() + 60000) })
    ).toThrow(/future/i);

    // Stale timestamp
    expect(() =>
      assertFreshMarketQuote({ ...baseQuote, lastUpdated: new Date(Date.now() - 120000) })
    ).toThrow(/stale/i);

    // Non-integer / zero / negative price
    expect(() =>
      assertFreshMarketQuote({ ...baseQuote, currentPricePaise: 1500.5 })
    ).toThrow(/invalid market price/i);
    expect(() =>
      assertFreshMarketQuote({ ...baseQuote, currentPricePaise: 0 })
    ).toThrow(/invalid market price/i);
    expect(() =>
      assertFreshMarketQuote({ ...baseQuote, currentPricePaise: -100 })
    ).toThrow(/invalid market price/i);

    // Closed market session
    expect(() =>
      assertFreshMarketQuote({ ...baseQuote, marketStatus: 'CLOSED' })
    ).toThrow(/closed/i);
  });

  it('blocks order execution when stock quote in MongoDB is stale or future-dated', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Stale Check',
      email: 'stale@tradeverse.in',
      password: 'password123',
    });

    await Stock.updateOne(
      { symbol: 'RELIANCE', exchange: 'NSE' },
      { $set: { lastUpdated: new Date(Date.now() - 120000) } }
    );

    const staleRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${reg.body.token}`)
      .send({
        symbol: 'RELIANCE',
        exchange: 'NSE',
        side: 'BUY',
        orderType: 'MARKET',
        quantity: 1,
      });
    expect(staleRes.status).toBe(422);
    expect(staleRes.body.code).toBe('STALE_MARKET_DATA');

    await Stock.updateOne(
      { symbol: 'RELIANCE', exchange: 'NSE' },
      { $set: { lastUpdated: new Date(Date.now() + 60000) } }
    );

    const futureRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${reg.body.token}`)
      .send({
        symbol: 'RELIANCE',
        exchange: 'NSE',
        side: 'BUY',
        orderType: 'MARKET',
        quantity: 1,
      });
    expect(futureRes.status).toBe(422);
    expect(futureRes.body.code).toBe('FUTURE_MARKET_TIMESTAMP');
  });
});
