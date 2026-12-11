import http from 'node:http';
import request from 'supertest';
import { io as createSocketClient } from 'socket.io-client';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { runMarketSimulationStep } from '../src/jobs/marketSimulation.job.js';
import Stock from '../src/models/Stock.js';
import { initSocketServer } from '../src/sockets/socket.js';
import { clearUserCollections, startReplicaSetMongo } from './testHarness.js';

let mongo;
let httpServer;
let baseUrl;
let app;

beforeAll(async () => {
  mongo = await startReplicaSetMongo();
  app = createApp({ authRateMax: 100, apiRateMax: 500 });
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
  if (httpServer) {
    await new Promise((resolve) => httpServer.close(resolve));
  }
  if (mongo) await mongo.stop();
});

beforeEach(async () => {
  await clearUserCollections();
  await Stock.updateMany({}, { $set: { lastUpdated: new Date() } });
});

describe('Socket.IO Subscription-Based Market Stream & Private Order/Portfolio Rooms', () => {
  it('delivers subscribed market updates only to subscribed rooms and restricts private events to owner', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Socket Trader',
      email: 'socket@tradeverse.in',
      password: 'password123',
    });
    const token = reg.body.token;

    const relianceClient = createSocketClient(baseUrl, {
      transports: ['websocket'],
      autoConnect: true,
    });
    const tcsOnlyClient = createSocketClient(baseUrl, {
      transports: ['websocket'],
      autoConnect: true,
    });
    const authClient = createSocketClient(baseUrl, {
      transports: ['websocket'],
      auth: { token },
      autoConnect: true,
    });

    await Promise.all([
      new Promise((resolve) => relianceClient.on('connect', resolve)),
      new Promise((resolve) => tcsOnlyClient.on('connect', resolve)),
      new Promise((resolve) => authClient.on('connect', resolve)),
    ]);

    try {
      relianceClient.emit('market:subscribe', { symbol: 'RELIANCE' });
      relianceClient.emit('market:subscribe', { symbol: 'INDICES' });
      tcsOnlyClient.emit('market:subscribe', { symbol: 'TCS' });

      // Wait briefly for room subscriptions to register on server
      await new Promise((r) => setTimeout(r, 80));

      const tcsReceivedSymbols = [];
      tcsOnlyClient.on('market:price_update', (evt) => {
        tcsReceivedSymbols.push(evt.symbol);
      });

      const relianceReceivedSymbols = [];
      const pricePromise = new Promise((resolve) => {
        relianceClient.on('market:price_update', (evt) => {
          relianceReceivedSymbols.push(evt.symbol);
          if (evt.symbol === 'RELIANCE') resolve(evt);
        });
      });
      const indexPromise = new Promise((resolve) => {
        relianceClient.once('market:index_update', resolve);
      });

      await runMarketSimulationStep();

      const [priceEvent, indexEvent] = await Promise.all([pricePromise, indexPromise]);
      expect(priceEvent.source).toBe('SIMULATED');
      expect(priceEvent.symbol).toBe('RELIANCE');
      expect(indexEvent.source).toBe('SIMULATED');

      // Subscription filtering verified: TCS subscriber must not receive RELIANCE updates
      expect(tcsReceivedSymbols.includes('TCS')).toBe(true);
      expect(tcsReceivedSymbols.includes('RELIANCE')).toBe(false);
      expect(relianceReceivedSymbols.every((s) => s === 'RELIANCE')).toBe(true);

      let publicReceivedPrivate = false;
      relianceClient.on('order:updated', () => {
        publicReceivedPrivate = true;
      });

      const privateOrderPromise = new Promise((resolve) => {
        authClient.once('order:updated', resolve);
      });
      const privatePortfolioPromise = new Promise((resolve) => {
        authClient.once('portfolio:updated', resolve);
      });

      const orderRes = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${token}`)
        .send({
          symbol: 'RELIANCE',
          exchange: 'NSE',
          side: 'BUY',
          orderType: 'MARKET',
          quantity: 5,
        });
      expect(orderRes.status).toBe(201);

      const [orderEvt, portfolioEvt] = await Promise.all([
        privateOrderPromise,
        privatePortfolioPromise,
      ]);
      expect(orderEvt.order.symbol).toBe('RELIANCE');
      expect(orderEvt.order.status).toBe('EXECUTED');
      expect(portfolioEvt.holdings).toHaveLength(1);
      expect(publicReceivedPrivate).toBe(false);

      // Phase 11: options:subscribe, rolling:subscribe, market:status, and private replay control
      relianceClient.emit('options:subscribe', { underlying: 'NIFTY50' });
      relianceClient.emit('rolling:subscribe');
      await new Promise((r) => setTimeout(r, 60));

      const statusPromise = new Promise((resolve) => {
        relianceClient.once('market:status', resolve);
      });
      const rollingPromise = new Promise((resolve) => {
        relianceClient.once('rolling:tick', resolve);
      });
      const optionsPromise = new Promise((resolve) => {
        relianceClient.once('options:update', resolve);
      });

      await runMarketSimulationStep({ ignorePause: true });

      const [statusEvt, rollingEvt, optionsEvt] = await Promise.all([
        statusPromise,
        rollingPromise,
        optionsPromise,
      ]);
      expect(statusEvt.timezone).toBe('Asia/Kolkata');
      expect(rollingEvt.status.offsetDays).toBe(30);
      expect(optionsEvt.chain.underlying).toBe('NIFTY50');
      expect(optionsEvt.chain.sourceType).toBe('SYNTHETIC_MODEL');
    } finally {
      relianceClient.disconnect();
      tcsOnlyClient.disconnect();
      authClient.disconnect();
    }
  });
});
