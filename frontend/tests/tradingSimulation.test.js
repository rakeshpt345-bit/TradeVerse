import assert from 'node:assert/strict';
import test from 'node:test';
import { configureStore } from '@reduxjs/toolkit';

// Provide minimal in-memory localStorage for Node test environment
const memoryStorage = new Map();
globalThis.localStorage = {
  getItem(key) {
    return memoryStorage.has(key) ? memoryStorage.get(key) : null;
  },
  setItem(key, val) {
    memoryStorage.set(key, String(val));
  },
  removeItem(key) {
    memoryStorage.delete(key);
  },
  clear() {
    memoryStorage.clear();
  },
};

const { default: apiClient } = await import('../src/services/apiClient.js');
const { marketService, resolveIndexId } = await import('../src/services/marketService.js');
const {
  optionsService,
  buildModifyOptionOrderUpdates,
  resolveKnownOptionIndexUnderlying,
  resolveOptionUnderlyingMatch,
} = await import('../src/services/optionsService.js');
const { simulationService } = await import('../src/services/simulationService.js');
const {
  buildCandleCacheKey,
  updateCandleCacheOnError,
  updateCandleCacheOnSuccess,
} = await import('../src/hooks/useStockCandles.js');
const { default: authReducer, loginUser, logoutUserThunk, registerUser } = await import(
  '../src/redux/features/authSlice.js'
);
const { default: walletReducer } = await import('../src/redux/features/walletSlice.js');
const {
  default: marketReducer,
  applySimulatedMarketStep,
  applySocketIndexUpdate,
  applySocketPriceUpdate,
  fetchMarketData,
} = await import('../src/redux/features/marketSlice.js');
const { default: portfolioReducer } = await import(
  '../src/redux/features/portfolioSlice.js'
);
const {
  default: ordersReducer,
  cancelPendingOrder,
  placePaperOrder,
  resetPaperTradingAccount,
} = await import('../src/redux/features/ordersSlice.js');
const { default: watchlistReducer, toggleWatchlist } = await import(
  '../src/redux/features/watchlistSlice.js'
);
const { calculateVirtualCharges, addMoney, mulMoney, subMoney } = await import(
  '../src/utils/money.js'
);

function createTestStore() {
  return configureStore({
    reducer: {
      auth: authReducer,
      wallet: walletReducer,
      market: marketReducer,
      portfolio: portfolioReducer,
      orders: ordersReducer,
      watchlist: watchlistReducer,
    },
  });
}

test('Demo auth defaults to logged out, has no real JWT, and rejects invalid inputs without storing passwords', async () => {
  globalThis.__TRADEVERSE_MOCK_MODE__ = true;
  localStorage.clear();
  const store = createTestStore();

  assert.equal(store.getState().auth.isAuthenticated, false);
  assert.equal(store.getState().auth.user, null);
  assert.equal(store.getState().auth.token, null);

  // Invalid login format
  const badLogin = await store.dispatch(loginUser({ email: 'bad', password: '123' }));
  assert.ok(badLogin.error);
  assert.equal(store.getState().auth.isAuthenticated, false);

  // Unregistered email in demo mode
  const unknownDemo = await store.dispatch(
    loginUser({ email: 'missing@tradeverse.test', password: 'password123' })
  );
  assert.ok(unknownDemo.error);
  assert.match(unknownDemo.payload, /No local demo profile found/i);

  // Invalid registration (mismatched passwords)
  const badReg = await store.dispatch(
    registerUser({
      name: 'Rohan',
      email: 'rohan@tradeverse.test',
      password: 'secret123',
      confirmPassword: 'different',
    })
  );
  assert.ok(badReg.error);
  assert.equal(store.getState().auth.isAuthenticated, false);
});

test('Invalid stock symbols return explicit not-found error instead of falling back to another stock', async () => {
  globalThis.__TRADEVERSE_MOCK_MODE__ = true;
  await assert.rejects(
    () => marketService.getStockDetails('INVALIDXYZ', 'NSE'),
    (err) => err.code === 'STOCK_NOT_FOUND' && err.status === 404
  );

  await assert.rejects(
    () => marketService.getStockDetails('', 'NSE'),
    (err) => err.code === 'INVALID_SYMBOL' && err.status === 400
  );

  await assert.rejects(
    () => marketService.getCandles('INVALIDXYZ', '1D'),
    (err) => err.code === 'STOCK_NOT_FOUND' && err.status === 404
  );
});

test('Standalone Demo Mode: Complete 10-step Paper Trading Simulation Lifecycle & Edge Cases', async () => {
  globalThis.__TRADEVERSE_MOCK_MODE__ = true;
  localStorage.clear();
  const store = createTestStore();

  // TEST 1: Fresh user registration
  const regRes = await store.dispatch(
    registerUser({
      name: 'Priya Nair',
      email: 'priya@tradeverse.test',
      password: 'password123',
      confirmPassword: 'password123',
    })
  );
  assert.equal(regRes.error, undefined);
  assert.equal(store.getState().auth.isAuthenticated, true);
  assert.equal(store.getState().auth.authMode, 'DEMO_LOCAL');
  assert.equal(store.getState().auth.token, null);
  for (const val of memoryStorage.values()) {
    assert.equal(val.includes('password123'), false);
  }

  let state = store.getState();
  assert.equal(state.wallet.availableBalance, 1000000);
  assert.equal(state.wallet.reservedBalance, 0);
  assert.equal(state.wallet.realizedPnL, 0);
  assert.equal(state.portfolio.holdings.length, 0);
  assert.equal(state.orders.items.length, 0);
  assert.equal(state.orders.transactions.length, 0);

  // TEST 2: Buy 10 shares of RELIANCE on NSE
  const relNsePrice = state.market.stocks.find((s) => s.symbol === 'RELIANCE').prices.NSE;
  const buyNseRes = await store.dispatch(
    placePaperOrder({
      symbol: 'RELIANCE',
      exchange: 'NSE',
      side: 'BUY',
      orderType: 'MARKET',
      quantity: 10,
    })
  );
  assert.equal(buyNseRes.error, undefined);
  state = store.getState();
  const nseOrderVal = mulMoney(relNsePrice, 10);
  const nseCharges = calculateVirtualCharges(nseOrderVal).total;
  const expectedAfterNseBuy = subMoney(1000000, addMoney(nseOrderVal, nseCharges));
  assert.equal(state.wallet.availableBalance, expectedAfterNseBuy);
  assert.equal(state.portfolio.holdings.length, 1);
  assert.equal(state.portfolio.holdings[0].exchange, 'NSE');
  assert.equal(state.portfolio.holdings[0].quantity, 10);
  assert.equal(state.orders.items[0].status, 'EXECUTED');

  // TEST 3: Buy 4 shares of RELIANCE on BSE (separate from NSE)
  await store.dispatch(
    placePaperOrder({
      symbol: 'RELIANCE',
      exchange: 'BSE',
      side: 'BUY',
      orderType: 'MARKET',
      quantity: 4,
    })
  );
  state = store.getState();
  assert.equal(state.portfolio.holdings.length, 2);

  // TEST 4: Sell 5 NSE shares
  const balanceBeforeSell = state.wallet.availableBalance;
  await store.dispatch(
    placePaperOrder({
      symbol: 'RELIANCE',
      exchange: 'NSE',
      side: 'SELL',
      orderType: 'MARKET',
      quantity: 5,
    })
  );
  state = store.getState();
  assert.equal(
    state.portfolio.holdings.find((h) => h.symbol === 'RELIANCE' && h.exchange === 'NSE').quantity,
    5
  );
  assert.equal(
    state.portfolio.holdings.find((h) => h.symbol === 'RELIANCE' && h.exchange === 'BSE').quantity,
    4
  );
  const sellVal = mulMoney(relNsePrice, 5);
  const sellCharges = calculateVirtualCharges(sellVal).total;
  assert.equal(
    state.wallet.availableBalance,
    addMoney(balanceBeforeSell, subMoney(sellVal, sellCharges))
  );

  // TEST 5: BUY limit order ABOVE current market price -> executes <= limit
  const infyNsePrice = state.market.stocks.find((s) => s.symbol === 'INFY').prices.NSE;
  const buyLimitAboveRes = await store.dispatch(
    placePaperOrder({
      symbol: 'INFY',
      exchange: 'NSE',
      side: 'BUY',
      orderType: 'LIMIT',
      quantity: 2,
      limitPrice: infyNsePrice + 50,
    })
  );
  assert.equal(buyLimitAboveRes.error, undefined);
  state = store.getState();
  assert.equal(state.orders.items[0].status, 'EXECUTED');
  assert.equal(state.orders.items[0].price, infyNsePrice);

  // TEST 6: BUY limit order BELOW current market price -> PENDING & reserves funds
  const balanceBeforePendingBuy = state.wallet.availableBalance;
  const lowLimit = 1400;
  await store.dispatch(
    placePaperOrder({
      symbol: 'INFY',
      exchange: 'NSE',
      side: 'BUY',
      orderType: 'LIMIT',
      quantity: 3,
      limitPrice: lowLimit,
    })
  );
  state = store.getState();
  const pendingBuyOrder = state.orders.items[0];
  assert.equal(pendingBuyOrder.status, 'PENDING');
  const expectedReserved = addMoney(
    mulMoney(lowLimit, 3),
    calculateVirtualCharges(mulMoney(lowLimit, 3)).total
  );
  assert.equal(state.wallet.reservedBalance, expectedReserved);
  assert.equal(state.wallet.availableBalance, subMoney(balanceBeforePendingBuy, expectedReserved));

  // TEST 7: SELL limit order ABOVE current market price -> PENDING & reserves shares
  await store.dispatch(
    placePaperOrder({
      symbol: 'RELIANCE',
      exchange: 'NSE',
      side: 'SELL',
      orderType: 'LIMIT',
      quantity: 3,
      limitPrice: relNsePrice + 100,
    })
  );
  state = store.getState();
  const pendingSellOrder = state.orders.items[0];
  assert.equal(pendingSellOrder.status, 'PENDING');
  assert.equal(
    state.portfolio.holdings.find((h) => h.symbol === 'RELIANCE' && h.exchange === 'NSE')
      .reservedQuantity,
    3
  );

  // TEST 8: Cancel pending BUY & SELL orders -> release reserved funds & shares
  await store.dispatch(cancelPendingOrder(pendingBuyOrder.id));
  await store.dispatch(cancelPendingOrder(pendingSellOrder.id));
  state = store.getState();
  assert.equal(state.wallet.reservedBalance, 0);
  assert.equal(state.wallet.availableBalance, balanceBeforePendingBuy);
  assert.equal(
    state.portfolio.holdings.find((h) => h.symbol === 'RELIANCE' && h.exchange === 'NSE')
      .reservedQuantity,
    0
  );

  // Executed order cannot be cancelled
  const cancelExec = await store.dispatch(
    cancelPendingOrder(buyLimitAboveRes.payload.order.id)
  );
  assert.ok(cancelExec.error);

  // TEST 9: Simulated price updates execute pending BUY and SELL limit orders once
  await store.dispatch(
    placePaperOrder({
      symbol: 'INFY',
      exchange: 'NSE',
      side: 'BUY',
      orderType: 'LIMIT',
      quantity: 2,
      limitPrice: 1450,
    })
  );
  await store.dispatch(
    applySimulatedMarketStep({ symbol: 'INFY', exchange: 'NSE', price: 1420 })
  );
  await store.dispatch(
    applySimulatedMarketStep({ symbol: 'INFY', exchange: 'NSE', price: 1410 })
  );
  assert.equal(
    store.getState().portfolio.holdings.find((h) => h.symbol === 'INFY' && h.exchange === 'NSE')
      .quantity,
    4
  );

  await store.dispatch(
    placePaperOrder({
      symbol: 'INFY',
      exchange: 'NSE',
      side: 'SELL',
      orderType: 'LIMIT',
      quantity: 2,
      limitPrice: 1600,
    })
  );
  await store.dispatch(
    applySimulatedMarketStep({ symbol: 'INFY', exchange: 'NSE', price: 1625 })
  );
  assert.equal(
    store.getState().portfolio.holdings.find((h) => h.symbol === 'INFY' && h.exchange === 'NSE')
      .quantity,
    2
  );

  // Edge cases
  const badSymbol = await store.dispatch(
    placePaperOrder({
      symbol: 'FAKECORP',
      exchange: 'NSE',
      side: 'BUY',
      orderType: 'MARKET',
      quantity: 1,
    })
  );
  assert.ok(badSymbol.error);

  await store.dispatch(toggleWatchlist({ symbol: 'RELIANCE', exchange: 'BSE' }));
  assert.equal(store.getState().watchlist.items.length, 1);

  // TEST 10: Reset account & logout
  await store.dispatch(resetPaperTradingAccount());
  state = store.getState();
  assert.equal(state.wallet.availableBalance, 1000000);
  assert.equal(state.portfolio.holdings.length, 0);
  assert.equal(state.orders.items.length, 0);

  await store.dispatch(logoutUserThunk());
  assert.equal(store.getState().auth.isAuthenticated, false);
  assert.equal(store.getState().auth.user, null);
});

test('Backend Mode (VITE_USE_MOCK_DATA=false): backend owns hydration, execution, errors, reset & logout', async () => {
  globalThis.__TRADEVERSE_MOCK_MODE__ = false;
  localStorage.clear();

  // Seed stale localStorage to prove backend mode ignores it completely
  localStorage.setItem(
    'tradeverse_account_data_usr_backend_1',
    JSON.stringify({
      wallet: { availableBalance: 999, reservedBalance: 0, realizedPnL: -500 },
      holdings: [{ symbol: 'STALE', exchange: 'NSE', quantity: 99, avgPrice: 1 }],
      orders: [],
      transactions: [],
      watchlist: ['STALE'],
    })
  );

  const apiCalls = [];
  let backendState = {
    wallet: {
      initialBalance: 1000000,
      availableBalance: 850000,
      reservedBalance: 0,
      realizedPnL: 12500,
      currency: 'INR',
      capitalGranted: true,
    },
    holdings: [
      {
        key: 'TCS:BSE',
        symbol: 'TCS',
        exchange: 'BSE',
        name: 'Tata Consultancy Services Ltd',
        quantity: 5,
        reservedQuantity: 0,
        avgPrice: 3200,
      },
    ],
    orders: [
      {
        id: 'BE-ORD-1',
        symbol: 'TCS',
        exchange: 'BSE',
        side: 'BUY',
        orderType: 'MARKET',
        quantity: 5,
        price: 3200,
        totalValue: 16000,
        charges: 20,
        status: 'EXECUTED',
        timestamp: '2026-12-05T10:00:00Z',
      },
    ],
    transactions: [
      {
        id: 'BE-TXN-1',
        orderId: 'BE-ORD-1',
        symbol: 'TCS',
        exchange: 'BSE',
        side: 'BUY',
        quantity: 5,
        price: 3200,
        grossValue: 16000,
        charges: 20,
        netAmount: 16020,
        realizedPnL: 0,
        timestamp: '2026-12-05T10:00:00Z',
      },
    ],
    watchlist: [{ symbol: 'TCS', exchange: 'BSE' }],
  };

  const originalAdapter = apiClient.defaults.adapter;
  apiClient.defaults.adapter = async (config) => {
    const method = (config.method || 'get').toUpperCase();
    const url = config.url || '';
    apiCalls.push({ method, url, data: config.data ? JSON.parse(config.data) : null });

    const makeResponse = (data, status = 200) => ({
      data,
      status,
      statusText: 'OK',
      headers: {},
      config,
    });

    if (method === 'POST' && url === '/auth/login') {
      return makeResponse({
        user: {
          id: 'usr_backend_1',
          name: 'Backend User',
          initials: 'BU',
          email: 'backend@tradeverse.in',
        },
        token: 'real-server-jwt-xyz',
      });
    }

    if (method === 'GET' && url === '/wallet') {
      return makeResponse({ wallet: backendState.wallet });
    }
    if (method === 'GET' && url === '/portfolio') {
      return makeResponse({ holdings: backendState.holdings });
    }
    if (method === 'GET' && url === '/orders') {
      return makeResponse({
        orders: backendState.orders,
        transactions: backendState.transactions,
      });
    }
    if (method === 'GET' && url === '/watchlist') {
      return makeResponse({ items: backendState.watchlist });
    }

    if (method === 'POST' && url === '/orders') {
      const payload = JSON.parse(config.data);
      if (payload.quantity > 100) {
        const err = new Error('Insufficient virtual balance on server.');
        err.response = {
          status: 400,
          data: {
            message: 'Insufficient virtual balance on server.',
            order: {
              id: 'BE-ORD-REJ',
              ...payload,
              price: 1550,
              totalValue: 1550 * payload.quantity,
              charges: 0,
              status: 'REJECTED',
              rejectionReason: 'Insufficient virtual balance on server.',
              timestamp: '2026-12-05T10:05:00Z',
            },
          },
        };
        throw err;
      }

      const execOrder = {
        id: 'BE-ORD-2',
        ...payload,
        price: 1550,
        totalValue: 1550 * payload.quantity,
        charges: 25,
        status: payload.orderType === 'LIMIT' ? 'PENDING' : 'EXECUTED',
        timestamp: '2026-12-05T10:05:00Z',
      };
      backendState = {
        ...backendState,
        wallet: {
          ...backendState.wallet,
          availableBalance: 834475,
          reservedBalance: payload.orderType === 'LIMIT' ? 15525 : 0,
        },
        holdings:
          payload.orderType === 'MARKET'
            ? [
                ...backendState.holdings,
                {
                  key: `${payload.symbol}:${payload.exchange}`,
                  symbol: payload.symbol,
                  exchange: payload.exchange,
                  name: 'Reliance Industries Limited',
                  quantity: payload.quantity,
                  reservedQuantity: 0,
                  avgPrice: 1550,
                },
              ]
            : backendState.holdings,
        orders: [execOrder, ...backendState.orders],
      };
      return makeResponse({
        order: execOrder,
        wallet: backendState.wallet,
        holdings: backendState.holdings,
        orders: backendState.orders,
        transactions: backendState.transactions,
      });
    }

    if (method === 'POST' && url === '/wallet/reset') {
      backendState = {
        wallet: {
          initialBalance: 1000000,
          availableBalance: 1000000,
          reservedBalance: 0,
          realizedPnL: 0,
          currency: 'INR',
          capitalGranted: true,
        },
        holdings: [],
        orders: [],
        transactions: [],
        watchlist: backendState.watchlist,
      };
      return makeResponse(backendState);
    }

    if (method === 'POST' && url === '/auth/logout') {
      return makeResponse({ ok: true });
    }

    throw new Error(`Unhandled mock backend route: ${method} ${url}`);
  };

  try {
    const store = createTestStore();

    // Login hydrates authoritative backend wallet/holdings/orders/watchlist (ignoring stale localStorage)
    const loginRes = await store.dispatch(
      loginUser({ email: 'backend@tradeverse.in', password: 'password123' })
    );
    assert.equal(loginRes.error, undefined);
    let state = store.getState();
    assert.equal(state.auth.authMode, 'JWT_BACKEND');
    assert.equal(state.auth.token, 'real-server-jwt-xyz');
    assert.equal(state.wallet.availableBalance, 850000);
    assert.equal(state.portfolio.holdings.length, 1);
    assert.equal(state.portfolio.holdings[0].symbol, 'TCS');
    assert.equal(state.portfolio.holdings[0].exchange, 'BSE');
    assert.equal(state.watchlist.items[0].symbol, 'TCS');

    // Submit Market BUY -> single POST /orders call, Redux updates from backend response
    const orderCallsBefore = apiCalls.filter((c) => c.url === '/orders' && c.method === 'POST').length;
    const buyRes = await store.dispatch(
      placePaperOrder({
        symbol: 'RELIANCE',
        exchange: 'NSE',
        side: 'BUY',
        orderType: 'MARKET',
        quantity: 10,
      })
    );
    assert.equal(buyRes.error, undefined);
    const orderCallsAfter = apiCalls.filter((c) => c.url === '/orders' && c.method === 'POST').length;
    assert.equal(orderCallsAfter - orderCallsBefore, 1);

    state = store.getState();
    assert.equal(state.wallet.availableBalance, 834475);
    assert.equal(state.portfolio.holdings.length, 2);
    assert.equal(state.orders.items[0].id, 'BE-ORD-2');

    // Backend rejection -> error surfaced, wallet & holdings remain unchanged
    const rejectedRes = await store.dispatch(
      placePaperOrder({
        symbol: 'RELIANCE',
        exchange: 'NSE',
        side: 'BUY',
        orderType: 'MARKET',
        quantity: 500,
      })
    );
    assert.ok(rejectedRes.error);
    assert.match(rejectedRes.payload.message, /Insufficient virtual balance on server/i);
    state = store.getState();
    assert.equal(state.wallet.availableBalance, 834475);
    assert.equal(state.orders.items[0].status, 'REJECTED');

    // Backend account reset
    await store.dispatch(resetPaperTradingAccount());
    state = store.getState();
    assert.equal(state.wallet.availableBalance, 1000000);
    assert.equal(state.portfolio.holdings.length, 0);
    assert.equal(state.orders.items.length, 0);

    // Logout clears state & token
    await store.dispatch(logoutUserThunk());
    state = store.getState();
    assert.equal(state.auth.isAuthenticated, false);
    assert.equal(state.auth.token, null);
    assert.equal(localStorage.getItem('tradeverse_token'), null);
    assert.equal(state.wallet.availableBalance, 0);
    assert.equal(state.portfolio.holdings.length, 0);
    assert.equal(state.watchlist.items.length, 0);
  } finally {
    apiClient.defaults.adapter = originalAdapter;
    globalThis.__TRADEVERSE_MOCK_MODE__ = undefined;
  }
});

test('applySocketIndexUpdate updates matching index value, change, changePercent, and sparkline', async () => {
  globalThis.__TRADEVERSE_MOCK_MODE__ = true;
  const store = createTestStore();

  // Ensure indices are populated via fetchMarketData
  await store.dispatch(fetchMarketData());
  const beforeNifty = store.getState().market.indices.find((i) => i.id === 'NIFTY50');
  const beforeSensex = store.getState().market.indices.find((i) => i.id === 'SENSEX');
  assert.ok(beforeNifty);
  assert.ok(beforeSensex);

  // Match by id
  store.dispatch(
    applySocketIndexUpdate({
      id: 'NIFTY50',
      symbol: 'NIFTY 50',
      value: 25450.75,
      change: 363.5,
      changePercent: 1.45,
      timestamp: '2026-12-07T07:30:00.000Z',
    })
  );

  const afterNifty = store.getState().market.indices.find((i) => i.id === 'NIFTY50');
  assert.equal(afterNifty.value, 25450.75);
  assert.equal(afterNifty.change, 363.5);
  assert.equal(afterNifty.changePercent, 1.45);
  assert.equal(afterNifty.sparkline[afterNifty.sparkline.length - 1], 25450.75);
  assert.equal(afterNifty.sparkline.length, beforeNifty.sparkline.length);

  // Match by symbol/name when id is omitted and compute change/changePercent from prevClose
  store.dispatch(
    applySocketIndexUpdate({
      symbol: 'SENSEX',
      value: 83000.0,
    })
  );
  const afterSensex = store.getState().market.indices.find((i) => i.id === 'SENSEX');
  assert.equal(afterSensex.value, 83000.0);
  assert.equal(afterSensex.sparkline[afterSensex.sparkline.length - 1], 83000.0);

  // Ignore invalid values & unknown indices
  store.dispatch(applySocketIndexUpdate({ id: 'NIFTY50', value: -10 }));
  store.dispatch(applySocketIndexUpdate({ id: 'UNKNOWN_IDX', value: 12345 }));
  assert.equal(
    store.getState().market.indices.find((i) => i.id === 'NIFTY50').value,
    25450.75
  );
});

test('Frontend orderService generates unique idempotencyKey per order and reuses it on transient retry', async () => {
  globalThis.__TRADEVERSE_MOCK_MODE__ = false;
  const { orderService } = await import('../src/services/orderService.js');
  const seenKeys = [];
  let attempt = 0;

  const originalAdapter = apiClient.defaults.adapter;
  apiClient.defaults.adapter = async (config) => {
    const body = JSON.parse(config.data);
    seenKeys.push(body.idempotencyKey);
    attempt += 1;
    // Fail first attempt with transient 503 network error
    if (attempt === 1) {
      const err = new Error('Temporary 503 unavailable');
      err.response = { status: 503, data: { message: 'Temporary 503 unavailable' } };
      throw err;
    }
    return {
      data: { order: { id: `ORD-${attempt}`, ...body, status: 'EXECUTED' } },
      status: 201,
      statusText: 'Created',
      headers: {},
      config,
    };
  };

  try {
    // First order retries after transient 503 and reuses the exact same idempotencyKey
    const res1 = await orderService.placeOrder({
      symbol: 'RELIANCE',
      exchange: 'NSE',
      side: 'BUY',
      orderType: 'MARKET',
      quantity: 2,
    });
    assert.equal(seenKeys.length, 2);
    assert.ok(seenKeys[0]);
    assert.equal(seenKeys[0], seenKeys[1]);
    assert.equal(res1.order.status, 'EXECUTED');

    // Second separate intentional order generates a brand new key
    await orderService.placeOrder({
      symbol: 'RELIANCE',
      exchange: 'NSE',
      side: 'BUY',
      orderType: 'MARKET',
      quantity: 2,
    });
    assert.equal(seenKeys.length, 3);
    assert.notEqual(seenKeys[2], seenKeys[0]);
  } finally {
    apiClient.defaults.adapter = originalAdapter;
    globalThis.__TRADEVERSE_MOCK_MODE__ = undefined;
  }
});

test('Chart timeframes do not fabricate unsupported historical ranges (6M, 5Y, ALL)', async () => {
  globalThis.__TRADEVERSE_MOCK_MODE__ = true;
  const supported = await marketService.getCandles('RELIANCE', '1D', 'NSE');
  assert.ok(Array.isArray(supported.candles) && supported.candles.length > 10);

  for (const tf of ['6M', '5Y', 'ALL']) {
    await assert.rejects(
      () => marketService.getCandles('RELIANCE', tf, 'NSE'),
      (err) => err.code === 'TIMEFRAME_UNSUPPORTED' && err.status === 400
    );
  }

  globalThis.__TRADEVERSE_MOCK_MODE__ = false;
  await assert.rejects(
    () => marketService.getCandles('RELIANCE', '5Y', 'NSE'),
    (err) => err.code === 'TIMEFRAME_UNSUPPORTED' && err.status === 400
  );
  globalThis.__TRADEVERSE_MOCK_MODE__ = undefined;
});

test('Chart annotation history supports undo, redo, delete, clear, and timeframe coordinate interpolation', async () => {
  const {
    createAnnotationHistory,
    commitAnnotationSnapshot,
    undoAnnotationHistory,
    redoAnnotationHistory,
    removeAnnotationById,
  } = await import('../src/utils/chartAnnotationsHistory.js');
  const { interpolateTimeToX, coordinateXToTime } = await import(
    '../src/utils/chartCoords.js'
  );

  let hist = createAnnotationHistory();
  hist = commitAnnotationSnapshot(hist, {
    drawings: [
      { id: 'd1', tool: 'HLINE', points: [{ time: 1000, price: 1550 }], color: '#00B386', label: 'Pivot' },
    ],
    levels: [{ id: 'l1', levelType: 'SUPPORT', price: 1500, color: '#00B386', label: 'Support' }],
  });
  assert.equal(hist.present.drawings.length, 1);
  assert.equal(hist.present.levels.length, 1);

  hist = commitAnnotationSnapshot(hist, removeAnnotationById(hist.present, 'd1'));
  assert.equal(hist.present.drawings.length, 0);

  hist = undoAnnotationHistory(hist);
  assert.equal(hist.present.drawings.length, 1);

  hist = redoAnnotationHistory(hist);
  assert.equal(hist.present.drawings.length, 0);

  const mockTimeScale = {
    timeToCoordinate: () => null,
    coordinateToTime: () => null,
    logicalToCoordinate: (idx) => idx * 20,
    coordinateToLogical: (x) => x / 20,
  };
  const candles = [
    { time: 1000 },
    { time: 2000 },
    { time: 3000 },
  ];
  assert.equal(interpolateTimeToX(1500, candles, mockTimeScale), 10);
  assert.equal(coordinateXToTime(10, candles, mockTimeScale), 1500);
});

test('annotationService persists drawings & S/R levels per user and symbol in both demo and backend modes', async () => {
  const { annotationService } = await import('../src/services/annotationService.js');
  localStorage.clear();

  globalThis.__TRADEVERSE_MOCK_MODE__ = true;
  await annotationService.saveAnnotations(
    'RELIANCE',
    {
      drawings: [{ id: 'd-demo', tool: 'TRENDLINE', points: [{ time: 100, price: 1500 }, { time: 200, price: 1560 }], color: '#00B386' }],
      levels: [{ id: 'l-demo', levelType: 'RESISTANCE', price: 1600, color: '#EF4444', label: 'R1' }],
    },
    'usr_demo_1'
  );

  const relUser1 = await annotationService.getAnnotations('RELIANCE', 'usr_demo_1');
  assert.equal(relUser1.drawings.length, 1);
  assert.equal(relUser1.levels[0].levelType, 'RESISTANCE');

  const tcsUser1 = await annotationService.getAnnotations('TCS', 'usr_demo_1');
  assert.equal(tcsUser1.drawings.length, 0);

  const relUser2 = await annotationService.getAnnotations('RELIANCE', 'usr_demo_2');
  assert.equal(relUser2.drawings.length, 0);

  await annotationService.clearAnnotations('RELIANCE', 'usr_demo_1');
  const cleared = await annotationService.getAnnotations('RELIANCE', 'usr_demo_1');
  assert.equal(cleared.levels.length, 0);

  // Verify backend REST paths when mock mode is disabled
  globalThis.__TRADEVERSE_MOCK_MODE__ = false;
  const calls = [];
  const originalAdapter = apiClient.defaults.adapter;
  apiClient.defaults.adapter = async (config) => {
    calls.push({ method: config.method.toUpperCase(), url: config.url, data: config.data });
    return {
      data: { symbol: 'INFY', drawings: [], levels: [] },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    };
  };

  try {
    await annotationService.getAnnotations('INFY');
    await annotationService.saveAnnotations('INFY', { drawings: [], levels: [{ id: 'l1', levelType: 'ENTRY', price: 1540, color: '#3B82F6', label: 'Entry' }] });
    await annotationService.clearAnnotations('INFY');

    assert.equal(calls[0].method, 'GET');
    assert.ok(calls[0].url.endsWith('/annotations/INFY'));
    assert.equal(calls[1].method, 'PUT');
    assert.equal(calls[2].method, 'DELETE');
  } finally {
    apiClient.defaults.adapter = originalAdapter;
    globalThis.__TRADEVERSE_MOCK_MODE__ = undefined;
  }
});

test('marketService returns NIFTY 50 (NSE) & SENSEX (BSE) index details, 1D-5Y simulated candles, and rejects unknown indices', async () => {
  globalThis.__TRADEVERSE_MOCK_MODE__ = true;

  const nifty = await marketService.getIndexDetails('NIFTY 50');
  assert.equal(nifty.index.id, 'NIFTY50');
  assert.equal(nifty.index.exchange, 'NSE');
  assert.ok(Array.isArray(nifty.index.candles) && nifty.index.candles.length > 20);

  const sensex = await marketService.getIndexDetails('sensex');
  assert.equal(sensex.index.id, 'SENSEX');
  assert.equal(sensex.index.exchange, 'BSE');

  for (const tf of ['1D', '1W', '1M', '3M', '6M', '1Y', '5Y']) {
    const candlesRes = await marketService.getIndexCandles('NIFTY50', tf);
    assert.equal(candlesRes.source, 'SIMULATED');
    assert.ok(Array.isArray(candlesRes.candles) && candlesRes.candles.length >= 25);
  }

  await assert.rejects(
    () => marketService.getIndexDetails('INVALID_INDEX'),
    (err) => err.code === 'INDEX_NOT_FOUND' && err.status === 404
  );

  // Backend mode hits /market/indices/:id endpoints
  globalThis.__TRADEVERSE_MOCK_MODE__ = false;
  const calls = [];
  const originalAdapter = apiClient.defaults.adapter;
  apiClient.defaults.adapter = async (config) => {
    calls.push({ url: config.url, params: config.params });
    return {
      data: { index: { id: 'NIFTY50', exchange: 'NSE' }, candles: [] },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    };
  };

  try {
    await marketService.getIndexDetails('NIFTY50');
    await marketService.getIndexCandles('SENSEX', '5Y');
    assert.ok(calls[0].url.endsWith('/market/indices/NIFTY50'));
    assert.ok(calls[1].url.endsWith('/market/indices/SENSEX/candles'));
    assert.equal(calls[1].params.timeframe, '5Y');
  } finally {
    apiClient.defaults.adapter = originalAdapter;
    globalThis.__TRADEVERSE_MOCK_MODE__ = undefined;
  }
});

test('Supports 30m timeframe, BANKNIFTY index, optionsService & simulationService in backend and demo modes', async () => {
  globalThis.__TRADEVERSE_MOCK_MODE__ = true;
  const bankNifty = await marketService.getIndexDetails('BANK NIFTY');
  assert.equal(bankNifty.index.id, 'BANKNIFTY');

  const c30m = await marketService.getCandles('RELIANCE', '30m', 'NSE');
  assert.equal(c30m.source, 'SIMULATED');
  assert.ok(c30m.candles.length >= 20);

  const demoChain = await optionsService.getOptionsChain({ underlying: 'NIFTY50' });
  assert.equal(demoChain.sourceType, 'SYNTHETIC_MODEL');
  assert.ok(demoChain.chain.rows.length > 5);

  const demoRolling = await simulationService.getRollingQuotes();
  assert.equal(demoRolling.rolling.offsetDays, 30);

  globalThis.__TRADEVERSE_MOCK_MODE__ = false;
  const calls = [];
  const originalAdapter = apiClient.defaults.adapter;
  apiClient.defaults.adapter = async (config) => {
    calls.push({ method: config.method, url: config.url, params: config.params });
    return {
      data: { ok: true, chain: { underlying: 'BANKNIFTY', rows: [] }, clock: { speed: 1 } },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    };
  };

  try {
    await optionsService.getOptionsChain({ underlying: 'BANKNIFTY' });
    await optionsService.placeOptionOrder({
      underlying: 'BANKNIFTY',
      expiryDate: '2026-12-24',
      strikePrice: 53400,
      optionType: 'CE',
      side: 'BUY',
      orderType: 'MARKET',
      lots: 1,
    });
    await simulationService.getClock();
    await simulationService.createReplaySession({ symbol: 'RELIANCE', timeframe: '30m' });
    await simulationService.getRollingQuotes();

    assert.ok(calls.some((c) => c.url === '/options/chain'));
    assert.ok(calls.some((c) => c.url === '/options/orders' && c.method === 'post'));
    assert.ok(calls.some((c) => c.url === '/market/clock'));
    assert.ok(calls.some((c) => c.url === '/replay/sessions' && c.method === 'post'));
    assert.ok(calls.some((c) => c.url === '/rolling/quotes'));
  } finally {
    apiClient.defaults.adapter = originalAdapter;
    globalThis.__TRADEVERSE_MOCK_MODE__ = undefined;
  }
});

test('apiClient deduplicates concurrent GETs, retries safe GETs on transient 503 only (never on 429 or POST), preserves Retry-After & scope, and isolates candle timeframes', async () => {
  globalThis.__TRADEVERSE_MOCK_MODE__ = false;
  marketService.clearCache();
  const originalAdapter = apiClient.defaults.adapter;

  let getStocksCalls = 0;
  let transient503Calls = 0;
  let rateLimitedGetCalls = 0;
  let loginPostCalls = 0;
  let indexDetailCalls = 0;
  let index1DCandleCalls = 0;
  let infy1WCandleCalls = 0;

  apiClient.defaults.adapter = async (config) => {
    const method = String(config.method || 'get').toUpperCase();
    const url = config.url || '';

    if (method === 'GET' && url === '/market/stocks') {
      getStocksCalls += 1;
      await new Promise((r) => setTimeout(r, 15));
      return {
        data: { stocks: [{ symbol: 'RELIANCE', price: 1550 }], source: 'SIMULATED' },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    }

    if (method === 'GET' && url === '/market/stocks/TCS/candles') {
      transient503Calls += 1;
      if (transient503Calls === 1) {
        const err = new Error('Service temporarily unavailable');
        err.response = {
          status: 503,
          headers: {},
          data: { message: 'Temporary 503' },
        };
        err.config = config;
        throw err;
      }
      return {
        data: { candles: [{ time: 1765200000, open: 10, high: 11, low: 9, close: 10.5 }], source: 'SIMULATED' },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    }

    if (method === 'GET' && url === '/market/stocks/INFY/candles') {
      const tf = config.params?.timeframe;
      if (tf === '1W') {
        infy1WCandleCalls += 1;
      } else {
        rateLimitedGetCalls += 1;
      }
      const err = new Error('Market feed rate-limited');
      err.response = {
        status: 429,
        headers: { 'retry-after': '42' },
        data: { message: 'Too many market reads', code: 'RATE_LIMITED', scope: 'MARKET_READ', retryAfterSeconds: 42 },
      };
      err.config = config;
      throw err;
    }

    if (method === 'GET' && url === '/market/indices/NIFTY50') {
      indexDetailCalls += 1;
      return {
        data: {
          index: {
            id: 'NIFTY50',
            name: 'NIFTY 50',
            exchange: 'NSE',
            value: 25300,
            candles: [{ time: 1765200000, open: 25200, high: 25320, low: 25180, close: 25300 }],
          },
          source: 'SIMULATED',
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    }

    if (method === 'GET' && url === '/market/indices/NIFTY50/candles') {
      index1DCandleCalls += 1;
      return {
        data: { candles: [], source: 'SIMULATED' },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    }

    if (method === 'POST' && url === '/auth/login') {
      loginPostCalls += 1;
      const err = new Error('Too many auth attempts');
      err.response = {
        status: 429,
        headers: { 'retry-after': '900' },
        data: { message: 'Too many authentication attempts', code: 'RATE_LIMITED', scope: 'AUTH', retryAfterSeconds: 900 },
      };
      err.config = config;
      throw err;
    }

    throw new Error(`Unexpected test route: ${method} ${url}`);
  };

  try {
    // 1. Concurrent identical GETs share one HTTP request
    const [a, b] = await Promise.all([
      apiClient.get('/market/stocks'),
      apiClient.get('/market/stocks'),
    ]);
    assert.equal(getStocksCalls, 1);
    assert.equal(a.stocks[0].symbol, 'RELIANCE');
    assert.equal(b.stocks[0].symbol, 'RELIANCE');

    // 2. Safe GET retries on transient 503 with backoff and recovers
    const candleRes = await marketService.getCandles('TCS', '1D', 'NSE');
    assert.equal(transient503Calls, 2);
    assert.equal(candleRes.candles.length, 1);

    // 3. HTTP 429 NEVER triggers automatic retry even on safe GET, and preserves Retry-After + scope
    await assert.rejects(
      () => marketService.getCandles('INFY', '1D', 'NSE'),
      (err) =>
        err.isRateLimited === true &&
        err.rateLimitScope === 'MARKET_READ' &&
        err.retryAfterSeconds === 42 &&
        err.status === 429
    );
    assert.equal(rateLimitedGetCalls, 1);

    // 4. Timeframe cache key strictly distinguishes 1D, 1W, 1M so 1W never inherits failed 1D cache
    const key1D = buildCandleCacheKey({ mode: 'stock', symbol: 'INFY', exchange: 'NSE', timeframe: '1D' });
    const key1W = buildCandleCacheKey({ mode: 'stock', symbol: 'INFY', exchange: 'NSE', timeframe: '1W' });
    const key1M = buildCandleCacheKey({ mode: 'stock', symbol: 'INFY', exchange: 'NSE', timeframe: '1M' });
    assert.notEqual(key1D, key1W);
    assert.notEqual(key1W, key1M);

    let hookCache = updateCandleCacheOnSuccess({}, key1D, [{ time: 1, open: 10, high: 12, low: 9, close: 11 }]);
    // Temporary 429 on 1D preserves valid cached 1D candles
    hookCache = updateCandleCacheOnError(hookCache, key1D, 'RATE_LIMITED');
    assert.equal(hookCache[key1D].candles.length, 1);
    // Switching to 1W when 1W fails does NOT expose 1D candles under 1W
    hookCache = updateCandleCacheOnError(hookCache, key1W, 'RATE_LIMITED');
    assert.equal(hookCache[key1W], undefined);
    // Confirmed 404 clears only that target key
    hookCache = updateCandleCacheOnError(hookCache, key1D, 'NOT_FOUND');
    assert.equal(hookCache[key1D], undefined);

    await assert.rejects(
      () => marketService.getCandles('INFY', '1W', 'NSE'),
      (err) => err.status === 429 && err.rateLimitScope === 'MARKET_READ'
    );
    assert.equal(infy1WCandleCalls, 1);

    // 5. Index details seeds 1D candle cache so follow-up 1D candle call makes ZERO duplicate requests
    await marketService.getIndexDetails('NIFTY50');
    const cachedIdxCandles = await marketService.getIndexCandles('NIFTY50', '1D');
    assert.equal(indexDetailCalls, 1);
    assert.equal(index1DCandleCalls, 0);
    assert.equal(cachedIdxCandles.candles.length, 1);

    // 6. Non-idempotent POST (login) is NEVER retried automatically on 429 and preserves AUTH scope & Retry-After
    await assert.rejects(
      () => apiClient.post('/auth/login', { email: 'a@b.com', password: 'secret' }),
      (err) =>
        err.isRateLimited === true &&
        err.rateLimitScope === 'AUTH' &&
        err.retryAfterSeconds === 900 &&
        err.isNotFound === false &&
        err.status === 429
    );
    assert.equal(loginPostCalls, 1);

    // 7. Socket price & index reducers update state directly from received payloads without mock fallback
    const store = createTestStore();
    store.dispatch({
      type: 'market/fetchAll/fulfilled',
      payload: {
        indices: [
          {
            id: 'NIFTY50',
            name: 'NIFTY 50',
            symbol: 'NIFTY 50',
            value: 25290,
            prevClose: 25100,
            change: 190,
            changePercent: 0.76,
            sparkline: [25200, 25250, 25290],
          },
        ],
        stocks: [
          {
            symbol: 'RELIANCE',
            name: 'Reliance Industries Limited',
            price: 1548,
            prices: { NSE: 1548, BSE: 1549 },
            prevClose: 1524,
            high: 1550,
            low: 1520,
            volume: 100000,
          },
        ],
        timestamp: '2026-12-10T10:00:00.000Z',
        source: 'SIMULATED',
      },
    });
    store.dispatch(
      applySocketPriceUpdate({
        symbol: 'RELIANCE',
        exchange: 'NSE',
        price: 1562.4,
        high: 1562.4,
        low: 1520,
        volume: 101250,
        change: 38.4,
        changePercent: 2.52,
        timestamp: '2026-12-10T10:01:00.000Z',
      })
    );
    store.dispatch(
      applySocketIndexUpdate({
        id: 'NIFTY50',
        symbol: 'NIFTY 50',
        value: 25345.5,
        change: 245.5,
        changePercent: 0.98,
        timestamp: '2026-12-10T10:01:00.000Z',
      })
    );
    const updatedMarket = store.getState().market;
    const rel = updatedMarket.stocks.find((s) => s.symbol === 'RELIANCE');
    const nifty = updatedMarket.indices.find((i) => i.id === 'NIFTY50');
    assert.equal(rel.price, 1562.4);
    assert.equal(rel.prices.NSE, 1562.4);
    assert.equal(rel.volume, 101250);
    assert.equal(nifty.value, 25345.5);
    assert.equal(nifty.changePercent, 0.98);
  } finally {
    apiClient.defaults.adapter = originalAdapter;
    marketService.clearCache();
    globalThis.__TRADEVERSE_MOCK_MODE__ = undefined;
  }
});

test('Options Service: NIFTY50/BANKNIFTY/SENSEX chains, quote lookup, order modify & position exit contracts', async () => {
  const originalAdapter = apiClient.defaults.adapter;
  try {
    // 1. Standalone mock chain preserves synthetic labels & SENSEX (BSE, lot 10)
    globalThis.__TRADEVERSE_MOCK_MODE__ = true;
    const underlyingsRes = await optionsService.getUnderlyings();
    assert.deepEqual(
      underlyingsRes.underlyings.map((u) => u.id),
      ['NIFTY50', 'BANKNIFTY', 'SENSEX']
    );

    const sensexChainRes = await optionsService.getOptionsChain({ underlying: 'SENSEX' });
    assert.equal(sensexChainRes.chain.underlying, 'SENSEX');
    assert.equal(sensexChainRes.chain.exchange, 'BSE');
    assert.equal(sensexChainRes.chain.lotSize, 10);
    assert.ok(sensexChainRes.chain.rows.length >= 5);
    assert.ok(sensexChainRes.chain.rows[0].ce.bid <= sensexChainRes.chain.rows[0].ce.ask);

    // 2. Backend mode dispatches canonical quote, order, modify, and position exit endpoints with idempotency
    globalThis.__TRADEVERSE_MOCK_MODE__ = false;
    const calls = [];
    apiClient.defaults.adapter = async (config) => {
      const method = (config.method || 'get').toUpperCase();
      const body = config.data ? JSON.parse(config.data) : null;
      calls.push({ method, url: config.url, params: config.params, body });
      return {
        data: { ok: true, id: 'opt_1' },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    };

    await optionsService.getExpiries('SENSEX');
    await optionsService.getContractQuote({ contractSymbol: 'SENSEX-20261217-82600-CE' });
    await optionsService.placeOptionOrder({
      underlying: 'SENSEX',
      expiryDate: '2026-12-17',
      strikePrice: 82600,
      optionType: 'CE',
      side: 'BUY',
      orderType: 'LIMIT',
      quantity: 20,
      limitPrice: 510,
    });
    await optionsService.modifyOptionOrder('opt_1', { limitPrice: 500, quantity: 10 });
    await optionsService.exitOptionPosition('pos_1', { quantity: 10, orderType: 'MARKET' });

    assert.equal(calls[0].url, '/options/expiries');
    assert.equal(calls[0].params.underlying, 'SENSEX');
    assert.equal(calls[1].url, '/options/quote');
    assert.equal(calls[1].params.contractSymbol, 'SENSEX-20261217-82600-CE');
    assert.equal(calls[2].method, 'POST');
    assert.equal(calls[2].url, '/options/orders');
    assert.ok(calls[2].body.idempotencyKey);
    assert.equal(calls[3].method, 'PATCH');
    assert.equal(calls[3].url, '/options/orders/opt_1');
    assert.equal(calls[3].body.limitPrice, 500);
    assert.equal(calls[4].method, 'POST');
    assert.equal(calls[4].url, '/options/positions/pos_1/exit');
    assert.ok(calls[4].body.idempotencyKey);

    // 3. Modify quantity conversion for unfilled and partially-filled orders (desiredRemaining -> newTotalQuantity)
    const unfilledOrd = { id: 'o1', quantity: 10, filledQuantity: 0, remainingQuantity: 10, limitPrice: 200 };
    assert.deepEqual(
      buildModifyOptionOrderUpdates(unfilledOrd, { desiredRemainingQuantity: '14' }),
      { quantity: 14 }
    );

    const partialOrd = { id: 'o2', quantity: 10, filledQuantity: 4, remainingQuantity: 6, limitPrice: 200 };
    // Increasing remaining from 6 -> 8 sends total = 4 + 8 = 12
    assert.deepEqual(
      buildModifyOptionOrderUpdates(partialOrd, { desiredRemainingQuantity: '8' }),
      { quantity: 12 }
    );
    // Decreasing remaining from 6 -> 2 sends total = 4 + 2 = 6 (never mistakenly 2 <= filled)
    assert.deepEqual(
      buildModifyOptionOrderUpdates(partialOrd, { desiredRemainingQuantity: '2', limitPrice: '195' }),
      { quantity: 6, limitPrice: 195 }
    );
    // Unchanged remaining produces empty qty update
    assert.deepEqual(
      buildModifyOptionOrderUpdates(partialOrd, { desiredRemainingQuantity: '6' }),
      {}
    );
    // Invalid remaining <= 0 throws cleanly
    assert.throws(() => buildModifyOptionOrderUpdates(partialOrd, { desiredRemainingQuantity: '0' }));

    // 4. Canonical underlying resolution confirms NIFTY50/BANKNIFTY/SENSEX and rejects unsupported stocks
    const canonicalUnderlyings = [
      { underlying: 'NIFTY50', displayName: 'NIFTY 50', exchange: 'NSE', lotSize: 75 },
      { underlying: 'BANKNIFTY', displayName: 'NIFTY BANK', exchange: 'NSE', lotSize: 30 },
      { underlying: 'SENSEX', displayName: 'SENSEX', exchange: 'BSE', lotSize: 10 },
    ];
    assert.equal(resolveOptionUnderlyingMatch(canonicalUnderlyings, 'NIFTY 50').underlying, 'NIFTY50');
    assert.equal(resolveOptionUnderlyingMatch(canonicalUnderlyings, 'BANKNIFTY').underlying, 'BANKNIFTY');
    assert.equal(resolveOptionUnderlyingMatch(canonicalUnderlyings, 'SENSEX').underlying, 'SENSEX');
    assert.deepEqual(resolveOptionUnderlyingMatch(canonicalUnderlyings, 'RELIANCE'), {
      supported: false,
      underlying: null,
      metadata: null,
    });
    assert.deepEqual(resolveOptionUnderlyingMatch([], 'NIFTY50'), {
      supported: false,
      underlying: null,
      metadata: null,
    });
    // Dynamically enabled individual stock matches cleanly once configured on backend
    assert.equal(
      resolveOptionUnderlyingMatch(
        [...canonicalUnderlyings, { underlying: 'RELIANCE', displayName: 'Reliance', exchange: 'NSE' }],
        'RELIANCE'
      ).supported,
      true
    );

    // Demo chains expose NIFTY50, BANKNIFTY, and SENSEX with ATM, ITM/OTM, IV, Bid, Ask, LTP
    globalThis.__TRADEVERSE_MOCK_MODE__ = true;
    for (const code of ['NIFTY50', 'BANKNIFTY', 'SENSEX']) {
      const res = await optionsService.getOptionsChain({ underlying: code });
      assert.equal(res.chain.underlying, code);
      assert.ok(res.chain.atmStrike > 0);
      assert.ok(res.chain.expiries.length >= 1);
      const atmRow = res.chain.rows.find((r) => r.isATM);
      assert.ok(atmRow);
      assert.ok(atmRow.ce.bid <= atmRow.ce.ask);
      assert.ok(atmRow.pe.bid <= atmRow.pe.ask);
      assert.ok(atmRow.ce.iv > 0 && atmRow.pe.iv > 0);
    }

    // 5. Synchronous canonical option index lookup never blocks on backend getUnderlyings()
    assert.equal(resolveIndexId('NIFTY 50'), 'NIFTY50');
    assert.equal(resolveIndexId('BANK NIFTY'), 'BANKNIFTY');
    assert.equal(resolveIndexId('BSE SENSEX'), 'SENSEX');
    assert.equal(resolveKnownOptionIndexUnderlying('NIFTY'), 'NIFTY50');
    assert.equal(resolveKnownOptionIndexUnderlying('NIFTY 50'), 'NIFTY50');
    assert.equal(resolveKnownOptionIndexUnderlying('NIFTY-50'), 'NIFTY50');
    assert.equal(resolveKnownOptionIndexUnderlying('BANK NIFTY'), 'BANKNIFTY');
    assert.equal(resolveKnownOptionIndexUnderlying('NIFTY BANK'), 'BANKNIFTY');
    assert.equal(resolveKnownOptionIndexUnderlying('BANKNIFTY'), 'BANKNIFTY');
    assert.equal(resolveKnownOptionIndexUnderlying('BSE SENSEX'), 'SENSEX');
    assert.equal(resolveKnownOptionIndexUnderlying('SENSEX'), 'SENSEX');
    assert.equal(resolveKnownOptionIndexUnderlying('RELIANCE'), null);
    assert.equal(resolveKnownOptionIndexUnderlying('UNKNOWN'), null);
  } finally {
    apiClient.defaults.adapter = originalAdapter;
    globalThis.__TRADEVERSE_MOCK_MODE__ = undefined;
  }
});
