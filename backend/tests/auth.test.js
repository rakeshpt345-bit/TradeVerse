import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import User from '../src/models/User.js';
import Wallet from '../src/models/Wallet.js';
import { clearUserCollections, startReplicaSetMongo } from './testHarness.js';

let mongo;
let app;

beforeAll(async () => {
  mongo = await startReplicaSetMongo();
  app = createApp({ authRateMax: 50, apiRateMax: 500 });
});

afterAll(async () => {
  if (mongo) await mongo.stop();
});

beforeEach(async () => {
  await clearUserCollections();
});

describe('Authentication, Profile & Security', () => {
  it('registers a user, hashes password, creates one ₹10,00,000 wallet, and returns JWT', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Rakesh Patel',
      email: 'RAKESH@Example.com',
      password: 'securepassword',
      experienceLevel: 'Beginner Learner',
    });

    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.email).toBe('rakesh@example.com');
    expect(res.body.user.password).toBeUndefined();

    const dbUser = await User.findById(res.body.user.id).select('+password');
    expect(dbUser.password).not.toBe('securepassword');
    expect(dbUser.password.startsWith('$2')).toBe(true);

    const wallets = await Wallet.find({ userId: dbUser._id });
    expect(wallets).toHaveLength(1);
    expect(wallets[0].availableBalancePaise).toBe(100000000);
    expect(wallets[0].capitalGranted).toBe(true);
  });

  it('rejects duplicate email registration with 409 CONFLICT', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'User One',
      email: 'dup@tradeverse.in',
      password: 'password123',
    });

    const res = await request(app).post('/api/auth/register').send({
      name: 'User Two',
      email: 'DUP@tradeverse.in',
      password: 'password456',
    });

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
    expect(res.body.code).toBe('EMAIL_EXISTS');
  });

  it('logs in with valid credentials and rejects wrong password', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Anita Verma',
      email: 'anita@tradeverse.in',
      password: 'mypassword99',
    });

    const bad = await request(app).post('/api/auth/login').send({
      email: 'anita@tradeverse.in',
      password: 'wrongpassword',
    });
    expect(bad.status).toBe(401);
    expect(bad.body.code).toBe('INVALID_CREDENTIALS');

    const ok = await request(app).post('/api/auth/login').send({
      email: 'anita@tradeverse.in',
      password: 'mypassword99',
    });
    expect(ok.status).toBe(200);
    expect(ok.body.token).toBeTruthy();
    expect(ok.body.user.email).toBe('anita@tradeverse.in');
  });

  it('blocks protected routes without valid JWT and invalidates JWT on logout', async () => {
    const noToken = await request(app).get('/api/auth/me');
    expect(noToken.status).toBe(401);

    const badToken = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(badToken.status).toBe(401);

    const reg = await request(app).post('/api/auth/register').send({
      name: 'Vikram Rao',
      email: 'vikram@tradeverse.in',
      password: 'password123',
    });
    const token = reg.body.token;

    const meOk = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meOk.status).toBe(200);
    expect(meOk.body.user.email).toBe('vikram@tradeverse.in');

    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${token}`);
    expect(logoutRes.status).toBe(200);

    // Token must now be revoked server-side
    const afterLogout = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(afterLogout.status).toBe(401);
    expect(afterLogout.body.code).toBe('TOKEN_REVOKED');
  });

  it('updates allowed profile fields and rejects mass-assignment & NoSQL injection', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Neha Singh',
      email: 'neha@tradeverse.in',
      password: 'password123',
    });
    const token = reg.body.token;

    const updateOk = await request(app)
      .put('/api/users/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Neha K Singh', preferredExchange: 'BSE', defaultOrderType: 'LIMIT' });
    expect(updateOk.status).toBe(200);
    expect(updateOk.body.user.name).toBe('Neha K Singh');
    expect(updateOk.body.user.preferredExchange).toBe('BSE');

    const massAssign = await request(app)
      .put('/api/auth/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ availableBalance: 99999999 });
    expect(massAssign.status).toBe(400);

    const nosql = await request(app).post('/api/auth/login').send({
      email: { $ne: null },
      password: 'password123',
    });
    expect(nosql.status).toBe(400);
    expect(nosql.body.code).toBe('VALIDATION_ERROR');
  });

  it('enforces auth rate limiting on excessive login attempts', async () => {
    const strictApp = createApp({ authRateMax: 2, apiRateMax: 100 });
    await request(strictApp).post('/api/auth/login').send({
      email: 'nobody@tradeverse.in',
      password: 'password123',
    });
    await request(strictApp).post('/api/auth/login').send({
      email: 'nobody@tradeverse.in',
      password: 'password123',
    });
    const third = await request(strictApp).post('/api/auth/login').send({
      email: 'nobody@tradeverse.in',
      password: 'password123',
    });
    expect(third.status).toBe(429);
    expect(third.body.code).toBe('RATE_LIMITED');
  });
});
