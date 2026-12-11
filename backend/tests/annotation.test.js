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

describe('Chart Annotations API (Drawings & Support/Resistance Levels)', () => {
  it('blocks unauthenticated requests and persists drawings and levels per user and symbol', async () => {
    const unauth = await request(app).get('/api/annotations/RELIANCE');
    expect(unauth.status).toBe(401);

    const regA = await request(app).post('/api/auth/register').send({
      name: 'Chart Trader A',
      email: 'chart_a@tradeverse.in',
      password: 'password123',
    });
    const tokenA = regA.body.token;

    const regB = await request(app).post('/api/auth/register').send({
      name: 'Chart Trader B',
      email: 'chart_b@tradeverse.in',
      password: 'password123',
    });
    const tokenB = regB.body.token;

    // Initial GET returns empty arrays cleanly
    const initialGet = await request(app)
      .get('/api/annotations/RELIANCE')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(initialGet.status).toBe(200);
    expect(initialGet.body.drawings).toEqual([]);
    expect(initialGet.body.levels).toEqual([]);

    // Save drawings and support/resistance/target levels for RELIANCE
    const payloadA = {
      drawings: [
        {
          id: 'drw-trend-1',
          tool: 'TRENDLINE',
          points: [
            { time: 1700000000, price: 1510.5 },
            { time: 1700086400, price: 1565.25 },
          ],
          color: '#00B386',
          label: 'Breakout Trend',
          lineWidth: 2,
          timeframe: '1D',
        },
        {
          id: 'drw-hline-1',
          tool: 'HLINE',
          points: [{ time: 1700000000, price: 1540 }],
          color: '#3B82F6',
          label: 'Pivot',
          lineWidth: 2,
          timeframe: '1D',
        },
      ],
      levels: [
        {
          id: 'lvl-sup-1',
          levelType: 'SUPPORT',
          price: 1500,
          color: '#00B386',
          label: 'Support Zone',
        },
        {
          id: 'lvl-res-1',
          levelType: 'RESISTANCE',
          price: 1600,
          color: '#EF4444',
          label: 'Resistance',
        },
        {
          id: 'lvl-tgt-1',
          levelType: 'TARGET',
          price: 1645.5,
          color: '#10B981',
          label: 'Target 1',
        },
      ],
    };

    const putRes = await request(app)
      .put('/api/annotations/RELIANCE')
      .set('Authorization', `Bearer ${tokenA}`)
      .send(payloadA);
    expect(putRes.status).toBe(200);
    expect(putRes.body.symbol).toBe('RELIANCE');
    expect(putRes.body.drawings).toHaveLength(2);
    expect(putRes.body.levels).toHaveLength(3);

    // Reload for User A
    const reloadA = await request(app)
      .get('/api/annotations/RELIANCE')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(reloadA.status).toBe(200);
    expect(reloadA.body.drawings[0].label).toBe('Breakout Trend');
    expect(reloadA.body.levels[0].levelType).toBe('SUPPORT');

    // Symbol isolation: TCS for User A is empty
    const tcsA = await request(app)
      .get('/api/annotations/TCS')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(tcsA.status).toBe(200);
    expect(tcsA.body.drawings).toEqual([]);
    expect(tcsA.body.levels).toEqual([]);

    // User isolation: User B sees empty for RELIANCE and clearing User B does not affect User A
    const getB = await request(app)
      .get('/api/annotations/RELIANCE')
      .set('Authorization', `Bearer ${tokenB}`);
    expect(getB.status).toBe(200);
    expect(getB.body.drawings).toEqual([]);
    expect(getB.body.levels).toEqual([]);

    await request(app)
      .delete('/api/annotations/RELIANCE')
      .set('Authorization', `Bearer ${tokenB}`);

    const checkAAfterB = await request(app)
      .get('/api/annotations/RELIANCE')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(checkAAfterB.body.drawings).toHaveLength(2);
    expect(checkAAfterB.body.levels).toHaveLength(3);

    // Clear User A annotations
    const delA = await request(app)
      .delete('/api/annotations/RELIANCE')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(delA.status).toBe(200);
    expect(delA.body.drawings).toEqual([]);
    expect(delA.body.levels).toEqual([]);
  });

  it('validates input schemas and rejects unknown symbols, negative prices, and invalid colors', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Validator User',
      email: 'val_chart@tradeverse.in',
      password: 'password123',
    });
    const token = reg.body.token;

    const unknownStock = await request(app)
      .get('/api/annotations/UNKNOWNXYZ')
      .set('Authorization', `Bearer ${token}`);
    expect(unknownStock.status).toBe(404);
    expect(unknownStock.body.code).toBe('STOCK_NOT_FOUND');

    const badPrice = await request(app)
      .put('/api/annotations/RELIANCE')
      .set('Authorization', `Bearer ${token}`)
      .send({
        drawings: [],
        levels: [
          {
            id: 'lvl-bad',
            levelType: 'SUPPORT',
            price: -100,
            color: '#00B386',
            label: 'Bad',
          },
        ],
      });
    expect(badPrice.status).toBe(400);

    const badColor = await request(app)
      .put('/api/annotations/RELIANCE')
      .set('Authorization', `Bearer ${token}`)
      .send({
        drawings: [
          {
            id: 'drw-bad',
            tool: 'HLINE',
            points: [{ time: 1700000000, price: 1500 }],
            color: 'red;alert(1)',
          },
        ],
        levels: [],
      });
    expect(badColor.status).toBe(400);

    const incompleteTrend = await request(app)
      .put('/api/annotations/RELIANCE')
      .set('Authorization', `Bearer ${token}`)
      .send({
        drawings: [
          {
            id: 'drw-trend-bad',
            tool: 'TRENDLINE',
            points: [{ time: 1700000000, price: 1500 }],
            color: '#00B386',
          },
        ],
        levels: [],
      });
    expect(incompleteTrend.status).toBe(400);
  });
});
