import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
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
});

describe('Watchlist (NSE/BSE Exchange-Specific & User Isolation)', () => {
  it('adds, deduplicates, isolates NSE/BSE entries, and deletes specific exchange items', async () => {
    const regA = await request(app).post('/api/auth/register').send({
      name: 'Watcher A',
      email: 'watcha@tradeverse.in',
      password: 'password123',
    });
    const regB = await request(app).post('/api/auth/register').send({
      name: 'Watcher B',
      email: 'watchb@tradeverse.in',
      password: 'password123',
    });

    const addNse = await request(app)
      .post('/api/watchlist')
      .set('Authorization', `Bearer ${regA.body.token}`)
      .send({ symbol: 'RELIANCE', exchange: 'NSE' });
    expect(addNse.status).toBe(201);

    // Duplicate NSE entry does not create duplicate row
    await request(app)
      .post('/api/watchlist')
      .set('Authorization', `Bearer ${regA.body.token}`)
      .send({ symbol: 'RELIANCE', exchange: 'NSE' });

    // Adding BSE entry creates separate item
    const addBse = await request(app)
      .post('/api/watchlist')
      .set('Authorization', `Bearer ${regA.body.token}`)
      .send({ symbol: 'RELIANCE', exchange: 'BSE' });
    expect(addBse.body.items).toHaveLength(2);

    // Invalid stock fails with 404
    const invalid = await request(app)
      .post('/api/watchlist')
      .set('Authorization', `Bearer ${regA.body.token}`)
      .send({ symbol: 'NONEXISTENT', exchange: 'NSE' });
    expect(invalid.status).toBe(404);

    // User B cannot see User A's watchlist
    const listB = await request(app)
      .get('/api/watchlist')
      .set('Authorization', `Bearer ${regB.body.token}`);
    expect(listB.body.items).toEqual([]);

    // Delete only NSE entry for User A
    const delNse = await request(app)
      .delete('/api/watchlist/RELIANCE?exchange=NSE')
      .set('Authorization', `Bearer ${regA.body.token}`);
    expect(delNse.status).toBe(200);
    expect(delNse.body.items).toHaveLength(1);
    expect(delNse.body.items[0].exchange).toBe('BSE');
  });
});
