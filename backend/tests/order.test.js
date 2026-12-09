import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { resetEnvCache } from '../src/config/environment.js';
import Order from '../src/models/Order.js';
import Stock from '../src/models/Stock.js';
import Wallet from '../src/models/Wallet.js';
import { matchPendingLimitOrders } from '../src/services/trading.service.js';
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
  resetEnvCache({ MONGODB_URI: mongo.uri, VIRTUAL_TRADING_CHARGES_BPS: '0' });
  await Stock.updateOne(
    { symbol: 'RELIANCE', exchange: 'NSE' },
    { $set: { currentPricePaise: rupeesToPaise(1500), lastUpdated: new Date() } }
  );
  await Stock.updateOne(
    { symbol: 'RELIANCE', exchange: 'BSE' },
    { $set: { currentPricePaise: rupeesToPaise(1505), lastUpdated: new Date() } }
  );
  await Stock.updateOne(
    { symbol: 'INFY', exchange: 'NSE' },
    { $set: { currentPricePaise: rupeesToPaise(1500), lastUpdated: new Date() } }
  );
});

async function createUser(email) {
  const res = await request(app).post('/api/auth/register').send({
    name: 'Trader',
    email,
    password: 'password123',
  });
  return res.body;
}

describe('Trading Engine, Idempotency, Cost Basis, Safe Cancellation & Concurrency', () => {
  it('executes NSE & BSE positions separately, computes weighted average, partial sell & realized P&L', async () => {
    const { token } = await createUser('trader1@tradeverse.in');

    const buy1 = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        symbol: 'RELIANCE',
        exchange: 'NSE',
        side: 'BUY',
        orderType: 'MARKET',
        quantity: 10,
      });
    expect(buy1.status).toBe(201);
    expect(buy1.body.order.status).toBe('EXECUTED');
    expect(buy1.body.wallet.availableBalance).toBe(985000);

    await Stock.updateOne(
      { symbol: 'RELIANCE', exchange: 'NSE' },
      { $set: { currentPricePaise: rupeesToPaise(1600), lastUpdated: new Date() } }
    );
    const buy2 = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        symbol: 'RELIANCE',
        exchange: 'NSE',
        side: 'BUY',
        orderType: 'MARKET',
        quantity: 10,
      });
    expect(buy2.status).toBe(201);
    const nseHolding = buy2.body.holdings.find(
      (h) => h.symbol === 'RELIANCE' && h.exchange === 'NSE'
    );
    expect(nseHolding.quantity).toBe(20);
    expect(nseHolding.avgPrice).toBe(1550);

    const buyBse = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        symbol: 'RELIANCE',
        exchange: 'BSE',
        side: 'BUY',
        orderType: 'MARKET',
        quantity: 4,
      });
    expect(buyBse.status).toBe(201);
    expect(buyBse.body.holdings).toHaveLength(2);

    await Stock.updateOne(
      { symbol: 'RELIANCE', exchange: 'NSE' },
      { $set: { currentPricePaise: rupeesToPaise(1650), lastUpdated: new Date() } }
    );
    const sellNse = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        symbol: 'RELIANCE',
        exchange: 'NSE',
        side: 'SELL',
        orderType: 'MARKET',
        quantity: 5,
      });
    expect(sellNse.status).toBe(201);
    expect(sellNse.body.wallet.realizedPnL).toBe(500);
    const updatedNse = sellNse.body.holdings.find(
      (h) => h.symbol === 'RELIANCE' && h.exchange === 'NSE'
    );
    const unchangedBse = sellNse.body.holdings.find(
      (h) => h.symbol === 'RELIANCE' && h.exchange === 'BSE'
    );
    expect(updatedNse.quantity).toBe(15);
    expect(updatedNse.avgPrice).toBe(1550);
    expect(unchangedBse.quantity).toBe(4);
  });

  it('includes BUY charges in holding cost basis, reduces realized P&L by SELL charges, and maintains exact balance/P&L consistency', async () => {
    resetEnvCache({ MONGODB_URI: mongo.uri, VIRTUAL_TRADING_CHARGES_BPS: '100' }); // 1% virtual charges
    const { token } = await createUser('charges@tradeverse.in');

    await Stock.updateOne(
      { symbol: 'INFY', exchange: 'NSE' },
      { $set: { currentPricePaise: rupeesToPaise(1000), lastUpdated: new Date() } }
    );

    // Buy 10 shares @ ₹1,000 => orderValue ₹10,000 + ₹100 buy charge = ₹10,100 cost basis (₹1,010 avg)
    const buyRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        symbol: 'INFY',
        exchange: 'NSE',
        side: 'BUY',
        orderType: 'MARKET',
        quantity: 10,
      });
    expect(buyRes.status).toBe(201);
    expect(buyRes.body.order.charges).toBe(100);
    expect(buyRes.body.wallet.availableBalance).toBe(989900);
    expect(buyRes.body.holdings[0].invested).toBe(10100);
    expect(buyRes.body.holdings[0].avgPrice).toBe(1010);
    expect(buyRes.body.holdings[0].unrealizedPnL).toBe(-100);

    // Move price to ₹1,200 and sell 5 shares => gross ₹6,000, sell charges ₹60, net ₹5,940
    // Sold cost basis = ₹10,100 * 5 / 10 = ₹5,050; realized P&L = 6000 - 5050 - 60 = ₹890
    await Stock.updateOne(
      { symbol: 'INFY', exchange: 'NSE' },
      { $set: { currentPricePaise: rupeesToPaise(1200), lastUpdated: new Date() } }
    );
    const sellRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        symbol: 'INFY',
        exchange: 'NSE',
        side: 'SELL',
        orderType: 'MARKET',
        quantity: 5,
      });
    expect(sellRes.status).toBe(201);
    expect(sellRes.body.order.charges).toBe(60);
    expect(sellRes.body.wallet.availableBalance).toBe(995840);
    expect(sellRes.body.wallet.realizedPnL).toBe(890);
    expect(sellRes.body.holdings[0].invested).toBe(5050);
    expect(sellRes.body.holdings[0].avgPrice).toBe(1010);

    // Verify full portfolio consistency: equity = 995840 + 6000 = 1001840 (+1840 = realized 890 + unrealized 950)
    const portfolioRes = await request(app)
      .get('/api/portfolio')
      .set('Authorization', `Bearer ${token}`);
    expect(portfolioRes.body.summary.totalPortfolioValue).toBe(1001840);
    expect(portfolioRes.body.summary.unrealizedPnL).toBe(950);
    expect(portfolioRes.body.summary.realizedPnL).toBe(890);
    expect(portfolioRes.body.summary.overallPnL).toBe(1840);
  });

  it('handles idempotency for concurrent identical keys, separate orders, and rejected orders', async () => {
    const { token } = await createUser('idem@tradeverse.in');

    // Concurrent identical requests with same idempotencyKey -> only ONE executes
    const sharedPayload = {
      symbol: 'RELIANCE',
      exchange: 'NSE',
      side: 'BUY',
      orderType: 'MARKET',
      quantity: 4,
      idempotencyKey: 'concurrent-key-abc',
    };
    const [c1, c2] = await Promise.all([
      request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${token}`)
        .send(sharedPayload),
      request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${token}`)
        .send(sharedPayload),
    ]);
    expect(c1.status).toBe(201);
    expect(c2.status).toBe(201);
    expect(c1.body.order.id).toBe(c2.body.order.id);
    expect(c2.body.holdings[0].quantity).toBe(4);

    // Separate intentional order with distinct key -> executes independently
    const separateOrder = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        symbol: 'RELIANCE',
        exchange: 'NSE',
        side: 'BUY',
        orderType: 'MARKET',
        quantity: 4,
        idempotencyKey: 'distinct-key-def',
      });
    expect(separateOrder.status).toBe(201);
    expect(separateOrder.body.order.id).not.toBe(c1.body.order.id);
    expect(separateOrder.body.holdings[0].quantity).toBe(8);

    // Rejected order idempotency: retrying rejected order with same key returns same REJECTED order
    const rejPayload = {
      symbol: 'RELIANCE',
      exchange: 'NSE',
      side: 'BUY',
      orderType: 'MARKET',
      quantity: 10000,
      idempotencyKey: 'rejected-key-xyz',
    };
    const rej1 = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send(rejPayload);
    const rej2 = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send(rejPayload);
    expect(rej1.status).toBe(422);
    expect(rej2.status).toBe(422);
    expect(rej1.body.order.id).toBe(rej2.body.order.id);
    expect(rej2.body.orders.filter((o) => o.status === 'REJECTED')).toHaveLength(1);
  });

  it('rejects insufficient balance, insufficient shares, invalid stock, invalid exchange & invalid quantity', async () => {
    const { token } = await createUser('errors@tradeverse.in');

    const badBalance = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        symbol: 'RELIANCE',
        exchange: 'NSE',
        side: 'BUY',
        orderType: 'MARKET',
        quantity: 1000,
      });
    expect(badBalance.status).toBe(422);
    expect(badBalance.body.code).toBe('INSUFFICIENT_BALANCE');
    expect(badBalance.body.order.status).toBe('REJECTED');

    const badShares = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        symbol: 'RELIANCE',
        exchange: 'NSE',
        side: 'SELL',
        orderType: 'MARKET',
        quantity: 5,
      });
    expect(badShares.status).toBe(422);
    expect(badShares.body.code).toBe('INSUFFICIENT_SHARES');

    const badStock = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        symbol: 'UNKNOWN',
        exchange: 'NSE',
        side: 'BUY',
        orderType: 'MARKET',
        quantity: 1,
      });
    expect(badStock.status).toBe(404);

    const badExchange = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        symbol: 'RELIANCE',
        exchange: 'NYSE',
        side: 'BUY',
        orderType: 'MARKET',
        quantity: 1,
      });
    expect(badExchange.status).toBe(400);

    const badQty = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        symbol: 'RELIANCE',
        exchange: 'NSE',
        side: 'BUY',
        orderType: 'MARKET',
        quantity: 0,
      });
    expect(badQty.status).toBe(400);
  });

  it('aborts cancellation if reservation release fails and resolves concurrent cancel vs match race safely', async () => {
    const { token, user } = await createUser('cancelrace@tradeverse.in');

    // Place pending BUY limit order (reserves 7000)
    const pending = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        symbol: 'INFY',
        exchange: 'NSE',
        side: 'BUY',
        orderType: 'LIMIT',
        quantity: 5,
        limitPrice: 1400,
      });
    const orderId = pending.body.order.id;

    // Simulate corrupted/missing reserved balance so release check fails -> must abort & keep PENDING!
    await Wallet.updateOne({ userId: user.id }, { $set: { reservedBalancePaise: 0 } });
    const failedCancel = await request(app)
      .patch(`/api/orders/${orderId}/cancel`)
      .set('Authorization', `Bearer ${token}`);
    expect(failedCancel.status).toBe(422);
    expect(failedCancel.body.code).toBe('RESERVATION_RELEASE_FAILED');

    const stillPending = await Order.findById(orderId);
    expect(stillPending.status).toBe('PENDING');

    // Restore valid reservation, make price eligible for matching, and race cancel vs matcher
    await Wallet.updateOne(
      { userId: user.id },
      { $set: { reservedBalancePaise: rupeesToPaise(7000) } }
    );
    await Stock.updateOne(
      { symbol: 'INFY', exchange: 'NSE' },
      { $set: { currentPricePaise: rupeesToPaise(1350), lastUpdated: new Date() } }
    );

    const [cancelRace, matchRace] = await Promise.all([
      request(app)
        .patch(`/api/orders/${orderId}/cancel`)
        .set('Authorization', `Bearer ${token}`),
      matchPendingLimitOrders(),
    ]);

    const finalOrder = await Order.findById(orderId);
    expect(['CANCELLED', 'EXECUTED']).toContain(finalOrder.status);
    // Exactly one of cancel (200) or matcher (1 matched) must have won
    if (finalOrder.status === 'EXECUTED') {
      expect(matchRace).toHaveLength(1);
      expect(cancelRace.status).toBe(422);
    } else {
      expect(cancelRace.status).toBe(200);
      expect(matchRace).toHaveLength(0);
    }

    const walletAfter = await Wallet.findOne({ userId: user.id });
    expect(walletAfter.reservedBalancePaise).toBe(0);
    expect(walletAfter.availableBalancePaise).toBeGreaterThanOrEqual(0);
  });

  it('prevents concurrent overspend and enforces ownership checks', async () => {
    const userA = await createUser('usera@tradeverse.in');
    const userB = await createUser('userb@tradeverse.in');

    const [res1, res2] = await Promise.all([
      request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({
          symbol: 'RELIANCE',
          exchange: 'NSE',
          side: 'BUY',
          orderType: 'MARKET',
          quantity: 400,
        }),
      request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({
          symbol: 'RELIANCE',
          exchange: 'NSE',
          side: 'BUY',
          orderType: 'MARKET',
          quantity: 400,
        }),
    ]);

    expect([res1.status, res2.status].sort()).toEqual([201, 422]);

    const pending = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({
        symbol: 'RELIANCE',
        exchange: 'NSE',
        side: 'BUY',
        orderType: 'LIMIT',
        quantity: 2,
        limitPrice: 1200,
      });

    const bView = await request(app)
      .get(`/api/orders/${pending.body.order.id}`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(bView.status).toBe(403);

    const bCancel = await request(app)
      .patch(`/api/orders/${pending.body.order.id}/cancel`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(bCancel.status).toBe(403);
  });
});
