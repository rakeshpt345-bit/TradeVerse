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
const { marketService } = await import('../src/services/marketService.js');
const { default: authReducer, loginUser, logoutUserThunk, registerUser } = await import(
  '../src/redux/features/authSlice.js'
);
const { default: walletReducer } = await import('../src/redux/features/walletSlice.js');
const {
  default: marketReducer,
  applySimulatedMarketStep,
  applySocketIndexUpdate,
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
