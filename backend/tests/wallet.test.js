import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import Stock from '../src/models/Stock.js';
import Transaction from '../src/models/Transaction.js';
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
  await Stock.updateMany({}, { $set: { lastUpdated: new Date() } });
});

async function createAuthUser(email = 'wallet@tradeverse.in') {
  const res = await request(app).post('/api/auth/register').send({
    name: 'Wallet Tester',
    email,
    password: 'password123',
  });
  return res.body;
}

describe('Virtual Wallet & Atomic Reset', () => {
  it('blocks unauthenticated wallet access and returns ₹10,00,000 initial wallet', async () => {
    const unauth = await request(app).get('/api/wallet');
    expect(unauth.status).toBe(401);

    const { token } = await createAuthUser();
    const walletRes = await request(app)
      .get('/api/wallet')
      .set('Authorization', `Bearer ${token}`);

    expect(walletRes.status).toBe(200);
    expect(walletRes.body.wallet).toMatchObject({
      initialBalance: 1000000,
      availableBalance: 1000000,
      reservedBalance: 0,
      realizedPnL: 0,
      currency: 'INR',
      capitalGranted: true,
    });
  });

  it('tracks trades in immutable transaction ledger and atomically resets account to ₹10,00,000', async () => {
    const { token, user } = await createAuthUser();

    // Place a market buy and a pending limit buy
    await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        symbol: 'RELIANCE',
        exchange: 'NSE',
        side: 'BUY',
        orderType: 'MARKET',
        quantity: 10,
      });

    await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        symbol: 'INFY',
        exchange: 'NSE',
        side: 'BUY',
        orderType: 'LIMIT',
        quantity: 5,
        limitPrice: 1200,
      });

    const txnRes = await request(app)
      .get('/api/transactions')
      .set('Authorization', `Bearer ${token}`);
    expect(txnRes.status).toBe(200);
    expect(txnRes.body.transactions).toHaveLength(1);

    // Reset wallet atomically
    const resetRes = await request(app)
      .post('/api/wallet/reset')
      .set('Authorization', `Bearer ${token}`);
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.wallet.availableBalance).toBe(1000000);
    expect(resetRes.body.wallet.reservedBalance).toBe(0);
    expect(resetRes.body.wallet.realizedPnL).toBe(0);
    expect(resetRes.body.holdings).toEqual([]);
    expect(resetRes.body.orders).toEqual([]);
    expect(resetRes.body.transactions).toEqual([]);

    // Confirm historical ledger remained immutable while post-reset trade history is clean
    const allWalletTxns = await request(app)
      .get('/api/wallet/transactions')
      .set('Authorization', `Bearer ${token}`);
    expect(allWalletTxns.body.transactions.some((t) => t.type === 'RESET')).toBe(true);
    expect(allWalletTxns.body.transactions.some((t) => t.type === 'INITIAL_CAPITAL')).toBe(true);

    const postResetTrades = await request(app)
      .get('/api/transactions')
      .set('Authorization', `Bearer ${token}`);
    expect(postResetTrades.body.transactions).toEqual([]);

    // Immutability check on Transaction model
    await expect(
      Transaction.updateOne({ userId: user.id }, { $set: { totalAmountPaise: 1 } })
    ).rejects.toThrow(/immutable/i);
  });
});
