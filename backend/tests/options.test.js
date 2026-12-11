import http from 'node:http';
import { io as createSocketClient } from 'socket.io-client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { resetEnvCache } from '../src/config/environment.js';
import { runLimitOrderMatchingCycle } from '../src/jobs/limitOrder.job.js';
import {
  executeOptionOrderFill,
  expireStaleOptionOrders,
  matchPendingOptionLimitOrders,
} from '../src/market-data/execution/virtualOptionsService.js';
import {
  calculateBlackScholesPrice,
  estimateImpliedVolatility,
} from '../src/market-data/options/blackScholes.js';
import { calculateOptionPriceAndGreeks } from '../src/market-data/options/optionGreeks.js';
import { setOptionQuoteTimestampOverride } from '../src/market-data/options/optionQuoteService.js';
import OptionOrder from '../src/models/OptionOrder.js';
import OptionPosition from '../src/models/OptionPosition.js';
import Stock from '../src/models/Stock.js';
import Transaction from '../src/models/Transaction.js';
import Wallet from '../src/models/Wallet.js';
import { getMarketDataProvider, resetMarketDataProvider } from '../src/services/marketData.service.js';
import { initSocketServer } from '../src/sockets/socket.js';
import { clearUserCollections, startReplicaSetMongo } from './testHarness.js';

let mongo;
let app;
let httpServer;
let baseUrl;

beforeAll(async () => {
  mongo = await startReplicaSetMongo();
  app = createApp({ authRateMax: 200, apiRateMax: 1000, marketReadRateMax: 1000, tradeWriteRateMax: 500 });
  httpServer = http.createServer(app);
  initSocketServer(httpServer);
  await new Promise((resolve) => {
    httpServer.listen(0, '127.0.0.1', () => {
      const { port } = httpServer.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  setOptionQuoteTimestampOverride(null);
  resetEnvCache();
  if (httpServer) {
    await new Promise((resolve) => httpServer.close(resolve));
  }
  if (mongo) await mongo.stop();
});

beforeEach(async () => {
  await clearUserCollections();
  setOptionQuoteTimestampOverride(null);
  resetEnvCache({ VIRTUAL_TRADING_CHARGES_BPS: 0 });
  resetMarketDataProvider();
  await Stock.updateMany({}, { $set: { lastUpdated: new Date(), marketStatus: 'OPEN' } });
});

async function registerTestUser(name, email) {
  const res = await request(app).post('/api/auth/register').send({
    name,
    email,
    password: 'password123',
  });
  return res.body;
}

describe('Complete Options Trading Engine (NIFTY50, BANKNIFTY, SENSEX)', () => {
  it('validates Black-Scholes math, Greeks, IV solver, and NIFTY50/BANKNIFTY/SENSEX underlyings, expiries & canonical quotes', async () => {
    const S = 25000;
    const K = 25000;
    const T = 30 / 365;
    const r = 0.065;
    const sigma = 0.18;

    const call = calculateOptionPriceAndGreeks({
      spotPrice: S,
      strikePrice: K,
      timeToExpiryYears: T,
      riskFreeRate: r,
      volatility: sigma,
      optionType: 'CE',
    });
    const put = calculateOptionPriceAndGreeks({
      spotPrice: S,
      strikePrice: K,
      timeToExpiryYears: T,
      riskFreeRate: r,
      volatility: sigma,
      optionType: 'PE',
    });

    expect(Math.abs((call.price - put.price) - (S - K * Math.exp(-r * T)))).toBeLessThan(0.05);
    expect(call.greeks.delta).toBeGreaterThan(0.45);
    expect(put.greeks.delta).toBeLessThan(-0.35);

    const recoveredIv = estimateImpliedVolatility({
      optionPrice: call.price,
      spotPrice: S,
      strikePrice: K,
      timeToExpiryYears: T,
      riskFreeRate: r,
      optionType: 'CE',
    });
    expect(Math.abs(recoveredIv - sigma)).toBeLessThan(0.0005);
    expect(
      calculateBlackScholesPrice({
        spotPrice: 25250,
        strikePrice: 25000,
        timeToExpiryYears: 0,
        riskFreeRate: r,
        volatility: sigma,
        optionType: 'CE',
      }).price
    ).toBe(250);

    // Check underlyings & expiries & SENSEX chain
    const underlyingsRes = await request(app).get('/api/options/underlyings');
    expect(underlyingsRes.status).toBe(200);
    expect(underlyingsRes.body.underlyings.map((u) => u.underlying)).toEqual(
      expect.arrayContaining(['NIFTY50', 'BANKNIFTY', 'SENSEX'])
    );

    const expRes = await request(app).get('/api/options/expiries?underlying=SENSEX');
    expect(expRes.status).toBe(200);
    expect(expRes.body.underlying).toBe('SENSEX');
    expect(expRes.body.expiries.length).toBe(3);

    const sensexChainRes = await request(app).get('/api/options/chain?underlying=SENSEX');
    expect(sensexChainRes.status).toBe(200);
    expect(sensexChainRes.body.chain.exchange).toBe('BSE');
    const atm = sensexChainRes.body.chain.rows.find((r) => r.isATM);
    expect(atm.ce.bid).toBeLessThanOrEqual(atm.ce.ask);

    const quoteRes = await request(app).get(
      `/api/options/quote?contractSymbol=${encodeURIComponent(atm.ce.contractSymbol)}`
    );
    expect(quoteRes.status).toBe(200);
    expect(quoteRes.body.quote.contractSymbol).toBe(atm.ce.contractSymbol);
    expect(quoteRes.body.quote.ask).toBe(atm.ce.ask);

    // Replay synchronization
    const { token } = await registerTestUser('Chain Sync', 'sync@tradeverse.in');
    const replay = await request(app)
      .post('/api/replay/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({ symbol: 'NIFTY50', timeframe: '5m' });
    const synced = await request(app)
      .get(`/api/options/chain?underlying=NIFTY50&replaySessionId=${replay.body.session.id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(synced.body.chain.spotPrice).toBe(replay.body.currentCandle.close);
  });

  it('executes BUY/SELL MARKET, partial & full exits, spread-strict LIMIT orders, modify/cancel, and P&L accounting', async () => {
    resetEnvCache({ VIRTUAL_TRADING_CHARGES_BPS: 10 });
    const { token } = await registerTestUser('Trader One', 'trader1@tradeverse.in');

    const chainRes = await request(app).get('/api/options/chain?underlying=SENSEX');
    const chain = chainRes.body.chain;
    const atm = chain.rows.find((r) => r.isATM);
    const quote = atm.ce;

    // 1. BUY MARKET of exact 50 units on SENSEX (validates asks + charges + totalBoughtQuantity)
    const buyMarket = await request(app)
      .post('/api/options/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        underlying: 'SENSEX',
        expiryDate: chain.selectedExpiry,
        strikePrice: quote.strikePrice,
        optionType: 'CE',
        side: 'BUY',
        orderType: 'MARKET',
        quantity: 50,
        idempotencyKey: 'buy-mkt-50',
      });
    expect(buyMarket.status).toBe(201);
    expect(buyMarket.body.order.status).toBe('FILLED');
    expect(buyMarket.body.order.executionPrice).toBe(quote.ask);
    expect(buyMarket.body.order.charges).toBeGreaterThan(0);
    expect(buyMarket.body.openPositions[0].totalBoughtQuantity).toBe(50);
    expect(buyMarket.body.openPositions[0].remainingQuantity).toBe(50);
    // Unrealized P&L reflects realistic BID exit valuation
    expect(buyMarket.body.openPositions[0].executableExitPrice).toBe(quote.bid);
    const posId = buyMarket.body.openPositions[0].id;

    // 2. Partial exit 20 units -> 30 remaining; then reserve 30 in pending LIMIT SELL -> prevents overselling
    const partialExit = await request(app)
      .post(`/api/options/positions/${posId}/exit`)
      .set('Authorization', `Bearer ${token}`)
      .send({ quantity: 20, orderType: 'MARKET' });
    expect(partialExit.status).toBe(201);
    expect(partialExit.body.order.status).toBe('FILLED');
    expect(partialExit.body.openPositions[0].remainingQuantity).toBe(30);
    expect(partialExit.body.openPositions[0].availableQuantity).toBe(30);

    // 3. LIMIT SELL strictly above current BID stays PENDING (even if limit == ltp when bid < ltp!)
    const sellLimitPrice = Number((quote.bid + 15).toFixed(2));
    const sellLimit = await request(app)
      .post('/api/options/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        underlying: 'SENSEX',
        expiryDate: chain.selectedExpiry,
        strikePrice: quote.strikePrice,
        optionType: 'CE',
        side: 'SELL',
        orderType: 'LIMIT',
        quantity: 30,
        limitPrice: sellLimitPrice,
      });
    expect(sellLimit.status).toBe(201);
    expect(sellLimit.body.order.status).toBe('PENDING');
    expect(sellLimit.body.openPositions[0].reservedQuantity).toBe(30);
    expect(sellLimit.body.openPositions[0].availableQuantity).toBe(0);

    // 4. Attempting to sell another contract while all 30 are reserved MUST fail
    const doubleSell = await request(app)
      .post('/api/options/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        underlying: 'SENSEX',
        expiryDate: chain.selectedExpiry,
        strikePrice: quote.strikePrice,
        optionType: 'CE',
        side: 'SELL',
        orderType: 'MARKET',
        quantity: 5,
      });
    expect(doubleSell.status).toBe(422);
    expect(doubleSell.body.code).toBe('NO_SHORT_OPTIONS_ALLOWED');

    // 5. Modify pending SELL LIMIT down to quantity 10 & check 20 units become available immediately
    const modifiedSell = await request(app)
      .patch(`/api/options/orders/${sellLimit.body.order.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ quantity: 10, limitPrice: Number((quote.bid + 10).toFixed(2)) });
    expect(modifiedSell.status).toBe(200);
    expect(modifiedSell.body.order.quantity).toBe(10);
    expect(modifiedSell.body.openPositions[0].reservedQuantity).toBe(10);
    expect(modifiedSell.body.openPositions[0].availableQuantity).toBe(20);

    // 6. Cancel pending SELL LIMIT -> releases all 10 reserved units
    const cancelledSell = await request(app)
      .patch(`/api/options/orders/${sellLimit.body.order.id}/cancel`)
      .set('Authorization', `Bearer ${token}`);
    expect(cancelledSell.status).toBe(200);
    expect(cancelledSell.body.order.status).toBe('CANCELLED');
    expect(cancelledSell.body.openPositions[0].reservedQuantity).toBe(0);
    expect(cancelledSell.body.openPositions[0].availableQuantity).toBe(30);

    // 7. Full exit closes remaining 30 units cleanly
    const fullExit = await request(app)
      .post(`/api/options/positions/${posId}/exit`)
      .set('Authorization', `Bearer ${token}`)
      .send({ orderType: 'MARKET' });
    expect(fullExit.status).toBe(201);
    expect(fullExit.body.openPositions).toHaveLength(0);
    expect(fullExit.body.closedPositions).toHaveLength(1);
    expect(fullExit.body.closedPositions[0].remainingQuantity).toBe(0);

    // 8. Check LIMIT BUY between bid & ask (ltp <= limit < ask) stays PENDING, modifies, then executes when spot lowers ask
    const niftyChain = (await request(app).get('/api/options/chain?underlying=NIFTY50')).body.chain;
    const niftyAtm = niftyChain.rows.find((r) => r.isATM).pe;
    const strictBuyLimit = await request(app)
      .post('/api/options/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        underlying: 'NIFTY50',
        expiryDate: niftyChain.selectedExpiry,
        strikePrice: niftyAtm.strikePrice,
        optionType: 'PE',
        side: 'BUY',
        orderType: 'LIMIT',
        quantity: 20,
        limitPrice: Math.max(0.5, Number((niftyAtm.ask - 5).toFixed(2))),
      });
    expect(strictBuyLimit.status).toBe(201);
    expect(strictBuyLimit.body.order.status).toBe('PENDING');
    expect(strictBuyLimit.body.wallet.reservedBalance).toBeGreaterThan(0);

    // Raise spot drastically so PE ask drops below limit -> matchPendingOptionLimitOrders fills it!
    const provider = getMarketDataProvider();
    const niftyIdx = provider.indices.find((i) => i.id === 'NIFTY50');
    niftyIdx.value += 500;
    const matched = await matchPendingOptionLimitOrders();
    expect(matched.some((m) => m.order.id === strictBuyLimit.body.order.id && m.order.status === 'FILLED')).toBe(true);
  });

  it('handles STOP_LOSS gap fill, STOP_LIMIT TRIGGERED -> FILLED transition, TARGET exit, PARTIALLY_FILLED & EXPIRED states', async () => {
    const { token, user } = await registerTestUser('Order Matrix', 'matrix@tradeverse.in');
    const provider = getMarketDataProvider();
    const bankIdx = provider.indices.find((i) => i.id === 'BANKNIFTY');

    const initChain = (await request(app).get('/api/options/chain?underlying=BANKNIFTY')).body.chain;
    const atmStrike = initChain.atmStrike;
    const atmCe = initChain.rows.find((r) => r.isATM).ce;

    // Buy 60 units of ATM BANKNIFTY CE
    await request(app)
      .post('/api/options/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        underlying: 'BANKNIFTY',
        expiryDate: initChain.selectedExpiry,
        strikePrice: atmStrike,
        optionType: 'CE',
        side: 'BUY',
        orderType: 'MARKET',
        quantity: 60,
      });

    // Place 1) STOP_LOSS (qty 20), 2) STOP_LIMIT (qty 20), 3) TARGET (qty 20)
    const slOrder = await request(app)
      .post('/api/options/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        underlying: 'BANKNIFTY',
        expiryDate: initChain.selectedExpiry,
        strikePrice: atmStrike,
        optionType: 'CE',
        side: 'SELL',
        orderType: 'STOP_LOSS',
        quantity: 20,
        triggerPrice: Number((atmCe.bid * 0.9).toFixed(2)),
      });
    expect(slOrder.status).toBe(201);
    expect(slOrder.body.order.status).toBe('PENDING');

    const slLimitOrder = await request(app)
      .post('/api/options/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        underlying: 'BANKNIFTY',
        expiryDate: initChain.selectedExpiry,
        strikePrice: atmStrike,
        optionType: 'CE',
        side: 'SELL',
        orderType: 'STOP_LIMIT',
        quantity: 20,
        triggerPrice: Number((atmCe.bid * 0.9).toFixed(2)),
        limitPrice: Number((atmCe.bid * 0.88).toFixed(2)),
      });
    expect(slLimitOrder.status).toBe(201);

    const tgtOrder = await request(app)
      .post('/api/options/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        underlying: 'BANKNIFTY',
        expiryDate: initChain.selectedExpiry,
        strikePrice: atmStrike,
        optionType: 'CE',
        side: 'SELL',
        orderType: 'TARGET',
        quantity: 20,
        triggerPrice: Number((atmCe.bid * 1.25).toFixed(2)),
      });
    expect(tgtOrder.status).toBe(201);

    // Gap spot sharply down -> STOP_LOSS fills at lower gap bid; STOP_LIMIT transitions PENDING -> TRIGGERED cleanly!
    const origBankSpot = bankIdx.value;
    bankIdx.value = origBankSpot - 700;
    await matchPendingOptionLimitOrders();

    const slDoc = await OptionOrder.findById(slOrder.body.order.id);
    const slLimDoc = await OptionOrder.findById(slLimitOrder.body.order.id);
    expect(slDoc.status).toBe('FILLED');
    expect(slDoc.executionPricePaise).toBeLessThanOrEqual(slDoc.triggerPricePaise);
    expect(slLimDoc.status).toBe('TRIGGERED');

    // Recover spot back up so STOP_LIMIT bid >= limitPrice -> TRIGGERED -> FILLED; push higher for TARGET!
    bankIdx.value = origBankSpot + 600;
    await matchPendingOptionLimitOrders();

    const slLimAfter = await OptionOrder.findById(slLimitOrder.body.order.id);
    const tgtAfter = await OptionOrder.findById(tgtOrder.body.order.id);
    expect(slLimAfter.status).toBe('FILLED');
    expect(tgtAfter.status).toBe('FILLED');

    // Verify PARTIALLY_FILLED & EXPIRED state machine transitions on a pending BUY LIMIT
    bankIdx.value = origBankSpot;
    const currentAtmCe = (
      await request(app).get('/api/options/chain?underlying=BANKNIFTY')
    ).body.chain.rows.find((r) => r.strikePrice === atmStrike).ce;
    const targetLimit = Math.max(50, Number((currentAtmCe.ask - 180).toFixed(2)));
    const farBuy = await request(app)
      .post('/api/options/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        underlying: 'BANKNIFTY',
        expiryDate: initChain.selectedExpiry,
        strikePrice: atmStrike,
        optionType: 'CE',
        side: 'BUY',
        orderType: 'LIMIT',
        quantity: 10,
        limitPrice: targetLimit,
      });
    expect(farBuy.body.order.status).toBe('PENDING');

    // Drop spot so Ask drops <= targetLimit, then partially fill 4 of 10 units
    bankIdx.value = origBankSpot - 600;
    const partialResult = await executeOptionOrderFill(farBuy.body.order.id, { fillQuantity: 4 });
    expect(partialResult.order.status).toBe('PARTIALLY_FILLED');
    expect(partialResult.order.filledQuantity).toBe(4);
    expect(partialResult.order.remainingQuantity).toBe(6);

    // Double-check partial expiry releases remaining 6 units' reserve atomically
    bankIdx.value = origBankSpot;
    const expired = await expireStaleOptionOrders({ forceExpiryDate: initChain.selectedExpiry });
    expect(expired.some((e) => e.order.id === farBuy.body.order.id && e.order.status === 'EXPIRED')).toBe(true);
    const afterExpireAcct = await request(app)
      .get('/api/options/positions')
      .set('Authorization', `Bearer ${token}`);
    expect(afterExpireAcct.body.wallet.reservedBalance).toBe(0);
    expect(afterExpireAcct.body.pendingOrders).toHaveLength(0);
    // Double fill on EXPIRED order must fail
    await expect(executeOptionOrderFill(farBuy.body.order.id, { userId: user.id })).rejects.toThrow();
  });

  it('blocks stale quotes, prevents concurrent overspend, enforces user ownership, and isolates private Socket.IO events', async () => {
    const userA = await registerTestUser('Owner A', 'ownerA@tradeverse.in');
    const userB = await registerTestUser('Intruder B', 'intruderB@tradeverse.in');

    const chain = (await request(app).get('/api/options/chain?underlying=NIFTY50')).body.chain;
    const itmCall = chain.rows[0].ce;

    // 1. Stale quote rejection
    setOptionQuoteTimestampOverride(Date.now() - 120000);
    const staleRes = await request(app)
      .post('/api/options/orders')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({
        underlying: 'NIFTY50',
        expiryDate: chain.selectedExpiry,
        strikePrice: itmCall.strikePrice,
        optionType: 'CE',
        side: 'BUY',
        orderType: 'MARKET',
        quantity: 5,
      });
    expect(staleRes.status).toBe(422);
    expect(staleRes.body.code).toBe('STALE_MARKET_DATA');
    setOptionQuoteTimestampOverride(null);

    // 2. Concurrent order overspend prevention
    const maxAffordableQty = Math.floor(1000000 / itmCall.ask);
    const chunk = Math.ceil(maxAffordableQty * 0.65);
    const [c1, c2] = await Promise.all([
      request(app)
        .post('/api/options/orders')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({
          underlying: 'NIFTY50',
          expiryDate: chain.selectedExpiry,
          strikePrice: itmCall.strikePrice,
          optionType: 'CE',
          side: 'BUY',
          orderType: 'MARKET',
          quantity: chunk,
        }),
      request(app)
        .post('/api/options/orders')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({
          underlying: 'NIFTY50',
          expiryDate: chain.selectedExpiry,
          strikePrice: itmCall.strikePrice,
          optionType: 'CE',
          side: 'BUY',
          orderType: 'MARKET',
          quantity: chunk,
        }),
    ]);
    const statuses = [c1.status, c2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 422]);

    // 3. Ownership check on modify/cancel/exit + Socket.IO private room isolation
    const pendingRes = await request(app)
      .post('/api/options/orders')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({
        underlying: 'NIFTY50',
        expiryDate: chain.selectedExpiry,
        strikePrice: itmCall.strikePrice,
        optionType: 'CE',
        side: 'BUY',
        orderType: 'LIMIT',
        quantity: 5,
        limitPrice: 1,
      });
    const orderIdA = pendingRes.body.order.id;

    const intruderModify = await request(app)
      .patch(`/api/options/orders/${orderIdA}`)
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ limitPrice: 2 });
    expect(intruderModify.status).toBe(403);

    const intruderCancel = await request(app)
      .patch(`/api/options/orders/${orderIdA}/cancel`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(intruderCancel.status).toBe(403);

    // Socket isolation test
    const clientA = createSocketClient(baseUrl, { transports: ['websocket'], auth: { token: userA.token } });
    const clientB = createSocketClient(baseUrl, { transports: ['websocket'], auth: { token: userB.token } });
    await Promise.all([
      new Promise((resolve) => clientA.on('connect', resolve)),
      new Promise((resolve) => clientB.on('connect', resolve)),
    ]);

    try {
      let bReceivedPrivate = false;
      clientB.on('options:order_updated', () => {
        bReceivedPrivate = true;
      });
      clientB.on('options:position_updated', () => {
        bReceivedPrivate = true;
      });

      const aPosUpdatePromise = new Promise((resolve) => {
        clientA.once('options:position_updated', resolve);
      });

      await runLimitOrderMatchingCycle();
      const posUpdateEvt = await aPosUpdatePromise;
      expect(posUpdateEvt.openPositions.length).toBe(1);
      await new Promise((r) => setTimeout(r, 80));
      expect(bReceivedPrivate).toBe(false);
    } finally {
      clientA.disconnect();
      clientB.disconnect();
    }
  });

  it('enforces execution eligibility inside executeOptionOrderFill for all order types and prevents concurrent double-fill', async () => {
    const { token, user } = await registerTestUser('Guard Tester', 'guard@tradeverse.in');
    const provider = getMarketDataProvider();
    const bankIdx = provider.indices.find((i) => i.id === 'BANKNIFTY');
    const origSpot = bankIdx.value;

    const chainRes = await request(app).get('/api/options/chain?underlying=BANKNIFTY');
    const chain = chainRes.body.chain;
    const atmStrike = chain.atmStrike;
    const atmCe = chain.rows.find((r) => r.isATM).ce;

    // Seed long position of 30 qty so we can place SELL LIMIT, STOP_LOSS, STOP_LIMIT, TARGET
    await request(app)
      .post('/api/options/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        underlying: 'BANKNIFTY',
        expiryDate: chain.selectedExpiry,
        strikePrice: atmStrike,
        optionType: 'CE',
        side: 'BUY',
        orderType: 'MARKET',
        quantity: 30,
      });

    // 1. Pending BUY LIMIT above Ask rejected when called directly before Ask <= limit
    const pendingBuy = await request(app)
      .post('/api/options/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        underlying: 'BANKNIFTY',
        expiryDate: chain.selectedExpiry,
        strikePrice: atmStrike,
        optionType: 'CE',
        side: 'BUY',
        orderType: 'LIMIT',
        quantity: 10,
        limitPrice: Math.max(50, Number((atmCe.ask - 180).toFixed(2))),
      });
    expect(pendingBuy.body.order.status).toBe('PENDING');

    // 2. Pending SELL LIMIT (above Bid), STOP_LOSS (below Bid), TARGET (above Bid), STOP_LIMIT (below Bid trigger)
    const sellLimit = await request(app)
      .post('/api/options/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        underlying: 'BANKNIFTY',
        expiryDate: chain.selectedExpiry,
        strikePrice: atmStrike,
        optionType: 'CE',
        side: 'SELL',
        orderType: 'LIMIT',
        quantity: 6,
        limitPrice: Number((atmCe.bid + 150).toFixed(2)),
      });
    const sellSl = await request(app)
      .post('/api/options/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        underlying: 'BANKNIFTY',
        expiryDate: chain.selectedExpiry,
        strikePrice: atmStrike,
        optionType: 'CE',
        side: 'SELL',
        orderType: 'STOP_LOSS',
        quantity: 6,
        triggerPrice: Number((atmCe.bid * 0.85).toFixed(2)),
      });
    const sellTgt = await request(app)
      .post('/api/options/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        underlying: 'BANKNIFTY',
        expiryDate: chain.selectedExpiry,
        strikePrice: atmStrike,
        optionType: 'CE',
        side: 'SELL',
        orderType: 'TARGET',
        quantity: 6,
        triggerPrice: Number((atmCe.bid + 150).toFixed(2)),
      });
    const sellStopLimit = await request(app)
      .post('/api/options/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        underlying: 'BANKNIFTY',
        expiryDate: chain.selectedExpiry,
        strikePrice: atmStrike,
        optionType: 'CE',
        side: 'SELL',
        orderType: 'STOP_LIMIT',
        quantity: 12,
        triggerPrice: Number((atmCe.bid * 0.88).toFixed(2)),
        limitPrice: Number((atmCe.bid * 0.85).toFixed(2)),
      });

    const walletBefore = await Wallet.findOne({ userId: user.id });
    const posBefore = await OptionPosition.findOne({
      userId: user.id,
      contractSymbol: atmCe.contractSymbol,
    });
    const txCountBefore = await Transaction.countDocuments({ userId: user.id });

    // Direct calls MUST reject with EXECUTION_CONDITION_NOT_MET and ZERO side effects
    await expect(executeOptionOrderFill(pendingBuy.body.order.id, { fillQuantity: 4 })).rejects.toMatchObject({
      code: 'EXECUTION_CONDITION_NOT_MET',
    });
    await expect(executeOptionOrderFill(sellLimit.body.order.id, { fillQuantity: 2 })).rejects.toMatchObject({
      code: 'EXECUTION_CONDITION_NOT_MET',
    });
    await expect(executeOptionOrderFill(sellSl.body.order.id)).rejects.toMatchObject({
      code: 'EXECUTION_CONDITION_NOT_MET',
    });
    await expect(executeOptionOrderFill(sellTgt.body.order.id)).rejects.toMatchObject({
      code: 'EXECUTION_CONDITION_NOT_MET',
    });
    await expect(executeOptionOrderFill(sellStopLimit.body.order.id)).rejects.toMatchObject({
      code: 'EXECUTION_CONDITION_NOT_MET',
    });

    const walletAfterReject = await Wallet.findOne({ userId: user.id });
    const posAfterReject = await OptionPosition.findOne({
      userId: user.id,
      contractSymbol: atmCe.contractSymbol,
    });
    expect(walletAfterReject.availableBalancePaise).toBe(walletBefore.availableBalancePaise);
    expect(walletAfterReject.reservedBalancePaise).toBe(walletBefore.reservedBalancePaise);
    expect(posAfterReject.quantity).toBe(posBefore.quantity);
    expect(posAfterReject.reservedQuantity).toBe(posBefore.reservedQuantity);
    expect(await Transaction.countDocuments({ userId: user.id })).toBe(txCountBefore);

    // Drop spot sharply so STOP_LOSS breaches trigger AND STOP_LIMIT transitions PENDING -> TRIGGERED (with bid < limit)
    bankIdx.value = origSpot - 700;
    const stopLimitTriggeredQuote = (
      await request(app).get(`/api/options/quote?contractSymbol=${atmCe.contractSymbol}`)
    ).body.quote;
    expect(stopLimitTriggeredQuote.ask).toBeLessThanOrEqual(pendingBuy.body.order.limitPrice);

    // Trigger STOP_LIMIT via matcher (now TRIGGERED, still below limitPrice) -> direct fill MUST STILL reject!
    await matchPendingOptionLimitOrders({ targetOrderId: sellStopLimit.body.order.id });
    const slLimTriggeredDoc = await OptionOrder.findById(sellStopLimit.body.order.id);
    expect(slLimTriggeredDoc.status).toBe('TRIGGERED');
    await expect(executeOptionOrderFill(sellStopLimit.body.order.id, { fillQuantity: 4 })).rejects.toMatchObject({
      code: 'EXECUTION_CONDITION_NOT_MET',
    });

    // BUY LIMIT partial fill succeeds cleanly once Ask <= limitPrice!
    const buyPartial = await executeOptionOrderFill(pendingBuy.body.order.id, { fillQuantity: 4 });
    expect(buyPartial.order.status).toBe('PARTIALLY_FILLED');
    expect(buyPartial.order.filledQuantity).toBe(4);
    expect(buyPartial.order.remainingQuantity).toBe(6);

    // Concurrent completion fills on remaining 6: exactly ONE succeeds, ONE fails!
    const concurrentBuy = await Promise.allSettled([
      executeOptionOrderFill(pendingBuy.body.order.id, { fillQuantity: 6 }),
      executeOptionOrderFill(pendingBuy.body.order.id, { fillQuantity: 6 }),
    ]);
    expect(concurrentBuy.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(concurrentBuy.filter((r) => r.status === 'rejected')).toHaveLength(1);
    const completedBuyDoc = await OptionOrder.findById(pendingBuy.body.order.id);
    expect(completedBuyDoc.status).toBe('FILLED');
    expect(completedBuyDoc.filledQuantity).toBe(10);
    expect(completedBuyDoc.remainingQuantity).toBe(0);

    // Push spot up so Bid >= SELL LIMIT, TARGET, and TRIGGERED STOP_LIMIT -> partial fills succeed cleanly!
    bankIdx.value = origSpot + 550;
    const slLimPartial = await executeOptionOrderFill(sellStopLimit.body.order.id, { fillQuantity: 5 });
    expect(slLimPartial.order.status).toBe('PARTIALLY_FILLED');
    expect(slLimPartial.order.filledQuantity).toBe(5);
    expect(slLimPartial.order.remainingQuantity).toBe(7);

    const sellLimPartial = await executeOptionOrderFill(sellLimit.body.order.id, { fillQuantity: 3 });
    expect(sellLimPartial.order.status).toBe('PARTIALLY_FILLED');
    expect(sellLimPartial.order.filledQuantity).toBe(3);
    expect(sellLimPartial.order.remainingQuantity).toBe(3);

    const tgtFill = await executeOptionOrderFill(sellTgt.body.order.id);
    expect(tgtFill.order.status).toBe('FILLED');
  });

  it('modifies unfilled and partially filled BUY/SELL orders accurately using total quantity and reconciles reservations', async () => {
    const { token, user } = await registerTestUser('Modify Tester', 'modify@tradeverse.in');
    const provider = getMarketDataProvider();
    const niftyIdx = provider.indices.find((i) => i.id === 'NIFTY50');
    const origNiftySpot = niftyIdx.value;

    const chain = (await request(app).get('/api/options/chain?underlying=NIFTY50')).body.chain;
    const atmCe = chain.rows.find((r) => r.isATM).ce;

    // 1. Modify an unfilled BUY LIMIT order (increase then decrease quantity)
    const buyLimitLow = Math.max(20, Number((atmCe.ask - 180).toFixed(2)));
    const unfilledBuy = await request(app)
      .post('/api/options/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        underlying: 'NIFTY50',
        expiryDate: chain.selectedExpiry,
        strikePrice: atmCe.strikePrice,
        optionType: 'CE',
        side: 'BUY',
        orderType: 'LIMIT',
        quantity: 10,
        limitPrice: buyLimitLow,
      });
    const initialRes = unfilledBuy.body.wallet.reservedBalance;

    const modUnfilledUp = await request(app)
      .patch(`/api/options/orders/${unfilledBuy.body.order.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ quantity: 14 });
    expect(modUnfilledUp.status).toBe(200);
    expect(modUnfilledUp.body.order.quantity).toBe(14);
    expect(modUnfilledUp.body.order.remainingQuantity).toBe(14);
    expect(modUnfilledUp.body.wallet.reservedBalance).toBeGreaterThan(initialRes);

    // Reset back to quantity: 10 before partial fill
    const modUnfilledBack = await request(app)
      .patch(`/api/options/orders/${unfilledBuy.body.order.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ quantity: 10 });
    expect(modUnfilledBack.body.order.quantity).toBe(10);

    // 2. Partial fill 4 of 10 -> filled=4, remaining=6
    niftyIdx.value = origNiftySpot - 500;
    const partialBuy = await executeOptionOrderFill(unfilledBuy.body.order.id, { fillQuantity: 4 });
    expect(partialBuy.order.status).toBe('PARTIALLY_FILLED');
    expect(partialBuy.order.filledQuantity).toBe(4);
    expect(partialBuy.order.remainingQuantity).toBe(6);
    const afterPartialReserve = partialBuy.wallet.reservedBalance;
    const afterPartialAvail = partialBuy.wallet.availableBalance;

    // Move spot back up so order doesn't auto-fill during modification tests
    niftyIdx.value = origNiftySpot;

    // 3. Reject total quantity <= filledQuantity (4 or 3)
    const badEqual = await request(app)
      .patch(`/api/options/orders/${unfilledBuy.body.order.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ quantity: 4 });
    expect(badEqual.status).toBe(400);

    const badLower = await request(app)
      .patch(`/api/options/orders/${unfilledBuy.body.order.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ quantity: 2 });
    expect(badLower.status).toBe(400);

    // 4. Decrease remaining from 6 -> 2 (frontend submits newTotal = 4 + 2 = 6)
    const modBuyDec = await request(app)
      .patch(`/api/options/orders/${unfilledBuy.body.order.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ quantity: 6 });
    expect(modBuyDec.status).toBe(200);
    expect(modBuyDec.body.order.quantity).toBe(6);
    expect(modBuyDec.body.order.filledQuantity).toBe(4);
    expect(modBuyDec.body.order.remainingQuantity).toBe(2);
    expect(modBuyDec.body.order.status).toBe('PARTIALLY_FILLED');
    expect(modBuyDec.body.wallet.reservedBalance).toBeLessThan(afterPartialReserve);
    expect(modBuyDec.body.wallet.availableBalance).toBeGreaterThan(afterPartialAvail);

    // 5. Increase remaining from 2 -> 8 (frontend submits newTotal = 4 + 8 = 12)
    const modBuyInc = await request(app)
      .patch(`/api/options/orders/${unfilledBuy.body.order.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ quantity: 12 });
    expect(modBuyInc.status).toBe(200);
    expect(modBuyInc.body.order.quantity).toBe(12);
    expect(modBuyInc.body.order.filledQuantity).toBe(4);
    expect(modBuyInc.body.order.remainingQuantity).toBe(8);
    expect(modBuyInc.body.wallet.reservedBalance).toBeGreaterThan(afterPartialReserve);

    // Cancel BUY partial order -> releases all remaining 8-unit reservation cleanly
    const cancelledBuyPartial = await request(app)
      .patch(`/api/options/orders/${unfilledBuy.body.order.id}/cancel`)
      .set('Authorization', `Bearer ${token}`);
    expect(cancelledBuyPartial.status).toBe(200);
    expect(cancelledBuyPartial.body.wallet.reservedBalance).toBe(0);

    // 6. Seed 20 more units (position now has 24 units) -> test SELL LIMIT partial fill + modify!
    await request(app)
      .post('/api/options/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        underlying: 'NIFTY50',
        expiryDate: chain.selectedExpiry,
        strikePrice: atmCe.strikePrice,
        optionType: 'CE',
        side: 'BUY',
        orderType: 'MARKET',
        quantity: 20,
      });

    const curQuote = (
      await request(app).get(`/api/options/quote?contractSymbol=${atmCe.contractSymbol}`)
    ).body.quote;
    const highSellLimit = Number((curQuote.bid + 150).toFixed(2));
    const sellLimitOrd = await request(app)
      .post('/api/options/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        underlying: 'NIFTY50',
        expiryDate: chain.selectedExpiry,
        strikePrice: atmCe.strikePrice,
        optionType: 'CE',
        side: 'SELL',
        orderType: 'LIMIT',
        quantity: 10,
        limitPrice: highSellLimit,
      });
    expect(sellLimitOrd.body.openPositions[0].reservedQuantity).toBe(10);

    // Raise spot so Bid >= highSellLimit, partially fill 4 -> remaining 6, reservedQuantity 6
    niftyIdx.value = origNiftySpot + 550;
    const partialSell = await executeOptionOrderFill(sellLimitOrd.body.order.id, { fillQuantity: 4 });
    expect(partialSell.order.status).toBe('PARTIALLY_FILLED');
    expect(partialSell.order.filledQuantity).toBe(4);
    expect(partialSell.order.remainingQuantity).toBe(6);
    expect(partialSell.openPositions[0].quantity).toBe(20);
    expect(partialSell.openPositions[0].reservedQuantity).toBe(6);

    // Reset spot back down so modify doesn't auto-execute immediately
    niftyIdx.value = origNiftySpot;

    // Increase SELL remaining from 6 -> 9 (total = 4 + 9 = 13 -> reserves 3 extra shares = 9)
    const modSellInc = await request(app)
      .patch(`/api/options/orders/${sellLimitOrd.body.order.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ quantity: 13 });
    expect(modSellInc.status).toBe(200);
    expect(modSellInc.body.order.filledQuantity).toBe(4);
    expect(modSellInc.body.order.remainingQuantity).toBe(9);
    expect(modSellInc.body.order.quantity).toBe(13);
    expect(modSellInc.body.openPositions[0].reservedQuantity).toBe(9);

    // Decrease SELL remaining from 9 -> 3 (total = 4 + 3 = 7 -> releases 6 reserved shares = 3)
    const modSellDec = await request(app)
      .patch(`/api/options/orders/${sellLimitOrd.body.order.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ quantity: 7 });
    expect(modSellDec.status).toBe(200);
    expect(modSellDec.body.order.filledQuantity).toBe(4);
    expect(modSellDec.body.order.remainingQuantity).toBe(3);
    expect(modSellDec.body.order.quantity).toBe(7);
    expect(modSellDec.body.openPositions[0].reservedQuantity).toBe(3);

    // Reject trying to reserve more than position quantity (total 30 -> remaining 26 > 20 available)
    const overSell = await request(app)
      .patch(`/api/options/orders/${sellLimitOrd.body.order.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ quantity: 30 });
    expect(overSell.status).toBe(422);

    // Raise spot and fill remaining 3 -> order becomes FILLED, reservedQuantity becomes 0!
    niftyIdx.value = origNiftySpot + 550;
    const sellFinish = await executeOptionOrderFill(sellLimitOrd.body.order.id);
    expect(sellFinish.order.status).toBe('FILLED');
    expect(sellFinish.order.filledQuantity).toBe(7);
    expect(sellFinish.order.remainingQuantity).toBe(0);
    const posFinal = await OptionPosition.findOne({
      userId: user.id,
      contractSymbol: atmCe.contractSymbol,
    });
    expect(posFinal.quantity).toBe(17);
    expect(posFinal.reservedQuantity).toBe(0);
  });

  it('continues STOP_LIMIT and STOP_LOSS partial fills properly via matchPendingOptionLimitOrders and preserves triggers/reservations', async () => {
    const { token, user } = await registerTestUser('Stop Partial', 'stop-partial@tradeverse.in');
    const provider = getMarketDataProvider();
    const bankIdx = provider.indices.find((i) => i.id === 'BANKNIFTY');
    const origSpot = bankIdx.value;

    const chain = (await request(app).get('/api/options/chain?underlying=BANKNIFTY')).body.chain;
    const atmStrike = chain.atmStrike;
    const atmCe = chain.rows.find((r) => r.isATM).ce;

    // Seed 50 units of BANKNIFTY ATM CE
    await request(app)
      .post('/api/options/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        underlying: 'BANKNIFTY',
        expiryDate: chain.selectedExpiry,
        strikePrice: atmStrike,
        optionType: 'CE',
        side: 'BUY',
        orderType: 'MARKET',
        quantity: 50,
      });

    // --- PART A: STOP_LIMIT partial fill continuation & cancellation ---
    const slLimTrigger = Number((atmCe.bid * 0.9).toFixed(2));
    const slLimLimit = Number((atmCe.bid * 0.94).toFixed(2));
    const slLimRes = await request(app)
      .post('/api/options/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        underlying: 'BANKNIFTY',
        expiryDate: chain.selectedExpiry,
        strikePrice: atmStrike,
        optionType: 'CE',
        side: 'SELL',
        orderType: 'STOP_LIMIT',
        quantity: 20,
        triggerPrice: slLimTrigger,
        limitPrice: slLimLimit,
      });
    const slLimId = slLimRes.body.order.id;

    // Place two STOP_LOSS orders as well (qty 15 for rebound continuation, qty 10 for partial cancel + concurrency)
    const slTrigger = Number((atmCe.bid * 0.9).toFixed(2));
    const slReboundRes = await request(app)
      .post('/api/options/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        underlying: 'BANKNIFTY',
        expiryDate: chain.selectedExpiry,
        strikePrice: atmStrike,
        optionType: 'CE',
        side: 'SELL',
        orderType: 'STOP_LOSS',
        quantity: 15,
        triggerPrice: slTrigger,
      });
    const slReboundId = slReboundRes.body.order.id;

    const slCancelRes = await request(app)
      .post('/api/options/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        underlying: 'BANKNIFTY',
        expiryDate: chain.selectedExpiry,
        strikePrice: atmStrike,
        optionType: 'CE',
        side: 'SELL',
        orderType: 'STOP_LOSS',
        quantity: 10,
        triggerPrice: slTrigger,
      });
    const slCancelId = slCancelRes.body.order.id;

    // Total reserved: 20 + 15 + 10 = 45
    let posDoc = await OptionPosition.findOne({ userId: user.id, contractSymbol: atmCe.contractSymbol });
    expect(posDoc.reservedQuantity).toBe(45);

    // 6. STOP_LOSS cannot execute before its initial trigger
    await expect(executeOptionOrderFill(slReboundId)).rejects.toMatchObject({
      code: 'EXECUTION_CONDITION_NOT_MET',
    });

    // Drop spot sharply so BID <= slTrigger (STOP_LIMIT triggers PENDING -> TRIGGERED with bid < limit; STOP_LOSS triggers!)
    bankIdx.value = origSpot - 700;

    // Activate STOP_LIMIT via matcher -> becomes TRIGGERED (bid < limit, remains TRIGGERED)
    await matchPendingOptionLimitOrders({ targetOrderId: slLimId });
    let slLimDoc = await OptionOrder.findById(slLimId);
    expect(slLimDoc.status).toBe('TRIGGERED');
    expect(slLimDoc.triggeredAt).toBeTruthy();
    const firstSlLimTrigAt = slLimDoc.triggeredAt.getTime();
    const firstSlLimTrigBid = slLimDoc.triggeredBidPaise;

    // 3. STOP_LIMIT remains TRIGGERED when BID is still below limit
    const beforeLimMatch = await matchPendingOptionLimitOrders({ targetOrderId: slLimId });
    expect(beforeLimMatch).toHaveLength(0);
    expect((await OptionOrder.findById(slLimId)).status).toBe('TRIGGERED');

    // 4. STOP_LOSS triggers and fills partially (6 of 15 on slReboundId; 4 of 10 on slCancelId)
    const slReboundPartial = await executeOptionOrderFill(slReboundId, { fillQuantity: 6 });
    expect(slReboundPartial.order.status).toBe('PARTIALLY_FILLED');
    expect(slReboundPartial.order.filledQuantity).toBe(6);
    expect(slReboundPartial.order.remainingQuantity).toBe(9);
    const slReboundDoc1 = await OptionOrder.findById(slReboundId);
    expect(slReboundDoc1.triggeredAt).toBeTruthy();
    const slOrigTrigAt = slReboundDoc1.triggeredAt.getTime();
    const slOrigTrigBid = slReboundDoc1.triggeredBidPaise;

    const slCancelPartial = await executeOptionOrderFill(slCancelId, { fillQuantity: 4 });
    expect(slCancelPartial.order.status).toBe('PARTIALLY_FILLED');
    expect(slCancelPartial.order.remainingQuantity).toBe(6);
    expect((await OptionOrder.findById(slCancelId)).reservedQuantity).toBe(6);

    // 8. Reservations decreased strictly by filled qty (45 - 6 - 4 = 35)
    posDoc = await OptionPosition.findOne({ userId: user.id, contractSymbol: atmCe.contractSymbol });
    expect(posDoc.quantity).toBe(40);
    expect(posDoc.reservedQuantity).toBe(35);

    // 9. Cancelling partially filled STOP_LOSS releases ONLY remaining 6 reservation (35 -> 29)
    const cancelledPartialSl = await request(app)
      .patch(`/api/options/orders/${slCancelId}/cancel`)
      .set('Authorization', `Bearer ${token}`);
    expect(cancelledPartialSl.status).toBe(200);
    expect(cancelledPartialSl.body.order.status).toBe('CANCELLED');
    expect(cancelledPartialSl.body.order.filledQuantity).toBe(4);
    expect(cancelledPartialSl.body.order.remainingQuantity).toBe(0);
    posDoc = await OptionPosition.findOne({ userId: user.id, contractSymbol: atmCe.contractSymbol });
    expect(posDoc.quantity).toBe(40);
    expect(posDoc.reservedQuantity).toBe(29); // 20 (STOP_LIMIT) + 9 (STOP_LOSS remaining)

    // Move spot UP slightly: BID recovers between trigger (slLimTrigger) and limit (slLimLimit),
    // AND wait — BID is now ABOVE original STOP_LOSS trigger!
    // Verify STOP_LIMIT fills partially once BID reaches >= limit, and stays PARTIALLY_FILLED if BID dips below limit again
    bankIdx.value = origSpot + 300; // Now BID >= slLimLimit AND BID > slTrigger!
    const slLimPartial = await executeOptionOrderFill(slLimId, { fillQuantity: 8 });
    expect(slLimPartial.order.status).toBe('PARTIALLY_FILLED');
    expect(slLimPartial.order.filledQuantity).toBe(8);
    expect(slLimPartial.order.remainingQuantity).toBe(12);
    slLimDoc = await OptionOrder.findById(slLimId);
    // 7. Trigger timestamps persist unchanged after partial fill
    expect(slLimDoc.triggeredAt.getTime()).toBe(firstSlLimTrigAt);
    expect(slLimDoc.triggeredBidPaise).toBe(firstSlLimTrigBid);

    // 3. Push spot back down so BID drops below STOP_LIMIT limitPrice -> PARTIALLY_FILLED must NOT fill via matcher
    bankIdx.value = origSpot - 500;
    const pausedLim = await matchPendingOptionLimitOrders({ targetOrderId: slLimId });
    expect(pausedLim).toHaveLength(0);
    expect((await OptionOrder.findById(slLimId)).status).toBe('PARTIALLY_FILLED');

    // 2. Push spot back UP so BID >= slLimLimit -> STOP_LIMIT PARTIALLY_FILLED finishes remaining 12 via matcher!
    // 5. At the same rebounded BID (> original slTrigger!), STOP_LOSS PARTIALLY_FILLED ALSO finishes remaining 9 via matcher!
    bankIdx.value = origSpot + 350;
    const reboundedQuote = (
      await request(app).get(`/api/options/quote?contractSymbol=${atmCe.contractSymbol}`)
    ).body.quote;
    expect(reboundedQuote.bid).toBeGreaterThan(slTrigger);
    expect(reboundedQuote.bid).toBeGreaterThanOrEqual(slLimLimit);

    // 10. Run CONCURRENT matchPendingOptionLimitOrders calls -> neither STOP_LIMIT nor STOP_LOSS double-fills!
    await Promise.all([
      matchPendingOptionLimitOrders(),
      matchPendingOptionLimitOrders(),
    ]);

    const finalSlLimDoc = await OptionOrder.findById(slLimId);
    const finalSlReboundDoc = await OptionOrder.findById(slReboundId);
    expect(finalSlLimDoc.status).toBe('FILLED');
    expect(finalSlLimDoc.filledQuantity).toBe(20);
    expect(finalSlLimDoc.remainingQuantity).toBe(0);
    expect(finalSlLimDoc.reservedQuantity).toBe(0);
    expect(finalSlLimDoc.triggeredAt.getTime()).toBe(firstSlLimTrigAt);

    expect(finalSlReboundDoc.status).toBe('FILLED');
    expect(finalSlReboundDoc.filledQuantity).toBe(15);
    expect(finalSlReboundDoc.remainingQuantity).toBe(0);
    expect(finalSlReboundDoc.reservedQuantity).toBe(0);
    // Second fill executed at the rebounded Bid (> trigger), while preserving original trigger timestamp & bid
    expect(finalSlReboundDoc.triggeredAt.getTime()).toBe(slOrigTrigAt);
    expect(finalSlReboundDoc.triggeredBidPaise).toBe(slOrigTrigBid);
    expect(finalSlReboundDoc.executionPricePaise).toBeGreaterThan(slOrigTrigBid);

    // 11. Verify Position, Wallet, Realized P&L & Transaction Ledger consistency (50 bought - 20 - 15 - 4 = 11 left, 0 reserved)
    const finalPos = await OptionPosition.findOne({
      userId: user.id,
      contractSymbol: atmCe.contractSymbol,
    });
    expect(finalPos.quantity).toBe(11);
    expect(finalPos.reservedQuantity).toBe(0);

    const buyTxs = await Transaction.find({ userId: user.id, type: 'OPTION_BUY' });
    const sellTxs = await Transaction.find({ userId: user.id, type: 'OPTION_SELL' });
    const totalSoldUnits = sellTxs.reduce((acc, t) => acc + t.quantity, 0);
    expect(buyTxs).toHaveLength(1);
    expect(totalSoldUnits).toBe(39); // 20 + 15 + 4
    expect(sellTxs).toHaveLength(5); // slRebound(6+9), slCancel(4), slLim(8+12)

    const finalWallet = await Wallet.findOne({ userId: user.id });
    const txRealized = sellTxs.reduce((acc, t) => acc + t.realizedPnLPaise, 0);
    expect(finalWallet.realizedPnLPaise).toBe(txRealized);
    expect(finalWallet.reservedBalancePaise).toBe(0);
  });
});
