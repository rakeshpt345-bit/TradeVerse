import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { isMockMode } from '../../services/apiClient.js';
import { generateIdempotencyKey, orderService } from '../../services/orderService.js';
import {
  cancelPaperOrder,
  matchPendingLimitOrders,
  submitPaperOrder,
} from '../../services/tradingEngine.js';
import { walletService } from '../../services/walletService.js';
import {
  loadSavedSession,
  loadUserAccountData,
  saveUserAccountData,
} from '../../utils/storage.js';
import { fetchBackendAccountSnapshot, hydrateAccountFromBackend } from './accountHydration.js';
import {
  addNotification,
  loginQuickDemo,
  loginUser,
  logoutUserThunk,
  registerUser,
} from './authSlice.js';
import { clearPortfolio, setHoldings } from './portfolioSlice.js';
import { resetWalletOnly, setWalletState } from './walletSlice.js';

function getInitialOrdersState() {
  if (!isMockMode()) return { orders: [], transactions: [] };
  const session = loadSavedSession();
  if (!session?.user?.id || session.authMode !== 'DEMO_LOCAL') {
    return { orders: [], transactions: [] };
  }
  const data = loadUserAccountData(session.user.id);
  return {
    orders: data.orders || [],
    transactions: data.transactions || [],
  };
}

const initialData = getInitialOrdersState();

function getAccountSnapshot(state) {
  return {
    wallet: {
      initialBalance: state.wallet.initialBalance,
      availableBalance: state.wallet.availableBalance,
      reservedBalance: state.wallet.reservedBalance,
      realizedPnL: state.wallet.realizedPnL,
      currency: state.wallet.currency,
      capitalGranted: state.wallet.capitalGranted,
    },
    holdings: state.portfolio.holdings,
    orders: state.orders.items,
    transactions: state.orders.transactions,
  };
}

function syncDemoStateToStore(dispatch, userId, nextState) {
  dispatch(setWalletState(nextState.wallet));
  dispatch(setHoldings(nextState.holdings));
  if (userId) {
    saveUserAccountData(userId, {
      wallet: nextState.wallet,
      holdings: nextState.holdings,
      orders: nextState.orders,
      transactions: nextState.transactions,
    });
  }
}

function validateBasicOrderInput(orderInput) {
  const symbol = String(orderInput?.symbol || '').trim().toUpperCase();
  const exchange = String(orderInput?.exchange || 'NSE').trim().toUpperCase();
  const side = String(orderInput?.side || '').trim().toUpperCase();
  const orderType = String(orderInput?.orderType || '').trim().toUpperCase();
  const rawQty = Number(orderInput?.quantity);
  const qty = Number.isInteger(rawQty) ? rawQty : Math.floor(rawQty);

  if (!symbol) return { error: 'Stock symbol is required.' };
  if (exchange !== 'NSE' && exchange !== 'BSE') {
    return { error: `Unsupported exchange "${exchange}".` };
  }
  if (side !== 'BUY' && side !== 'SELL') {
    return { error: 'Order side must be BUY or SELL.' };
  }
  if (orderType !== 'MARKET' && orderType !== 'LIMIT') {
    return { error: 'Order type must be MARKET or LIMIT.' };
  }
  if (!Number.isFinite(rawQty) || rawQty <= 0 || rawQty !== qty) {
    return { error: 'Quantity must be a positive whole number of shares.' };
  }
  if (orderType === 'LIMIT') {
    const limit = Number(orderInput?.limitPrice);
    if (!Number.isFinite(limit) || limit <= 0) {
      return { error: 'Limit price must be greater than ₹0.00.' };
    }
  }
  return {
    clean: {
      symbol,
      exchange,
      side,
      orderType,
      quantity: qty,
      ...(orderType === 'LIMIT' ? { limitPrice: Number(orderInput.limitPrice) } : {}),
      idempotencyKey: orderInput?.idempotencyKey || generateIdempotencyKey(),
    },
  };
}

export const placePaperOrder = createAsyncThunk(
  'orders/placePaperOrder',
  async (orderInput, { getState, dispatch, rejectWithValue }) => {
    const state = getState();

    // Backend as sole source of truth when VITE_USE_MOCK_DATA=false
    if (!isMockMode()) {
      const { error: inputError, clean } = validateBasicOrderInput(orderInput);
      if (inputError) {
        return rejectWithValue({ message: inputError });
      }

      try {
        const res = await orderService.placeOrder(clean);
        const ord = res?.order || res;

        if (ord?.status === 'REJECTED') {
          if (res?.wallet) dispatch(setWalletState(res.wallet));
          if (Array.isArray(res?.holdings)) dispatch(setHoldings(res.holdings));
          return rejectWithValue({
            message:
              ord.rejectionReason ||
              res?.message ||
              'Order was rejected by the server.',
            rejectedOrder: ord,
            orders: Array.isArray(res?.orders) ? res.orders : undefined,
          });
        }

        let nextOrders = Array.isArray(res?.orders) ? res.orders : null;
        let nextTransactions = Array.isArray(res?.transactions)
          ? res.transactions
          : null;

        if (res?.wallet) dispatch(setWalletState(res.wallet));
        if (Array.isArray(res?.holdings)) dispatch(setHoldings(res.holdings));

        // If backend returned partial payload, re-hydrate authoritative snapshot from backend
        if (!res?.wallet || !Array.isArray(res?.holdings) || !nextOrders) {
          const snapshot = await fetchBackendAccountSnapshot();
          dispatch(setWalletState(snapshot.wallet));
          dispatch(setHoldings(snapshot.holdings));
          nextOrders = snapshot.orders;
          nextTransactions = snapshot.transactions;
        }

        if (ord?.symbol) {
          dispatch(
            addNotification({
              title: ord.status === 'EXECUTED' ? 'Order Executed' : 'Limit Order Pending',
              message: `${ord.side} ${ord.quantity} ${ord.symbol} (${ord.exchange}) @ ₹${Number(
                ord.price || 0
              ).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
              type: ord.status === 'EXECUTED' ? 'success' : 'info',
            })
          );
        }

        return {
          order: ord,
          orders: nextOrders,
          transactions: nextTransactions ?? state.orders.transactions,
        };
      } catch (err) {
        const errData = err?.data;
        return rejectWithValue({
          message: err.message || 'Order execution failed.',
          rejectedOrder: errData?.order,
          orders: Array.isArray(errData?.orders) ? errData.orders : undefined,
        });
      }
    }

    // Standalone educational demo mode
    const userId = state.auth.user?.id;
    const snapshot = getAccountSnapshot(state);
    const outcome = submitPaperOrder(snapshot, state.market.stocks, orderInput);

    if (!outcome.ok) {
      if (outcome.state) {
        syncDemoStateToStore(dispatch, userId, outcome.state);
      }
      return rejectWithValue({
        message: outcome.error,
        orders: outcome.state?.orders || state.orders.items,
      });
    }

    syncDemoStateToStore(dispatch, userId, outcome.state);

    const ord = outcome.order;
    dispatch(
      addNotification({
        title: ord.status === 'EXECUTED' ? 'Order Executed' : 'Limit Order Pending',
        message: `${ord.side} ${ord.quantity} ${ord.symbol} (${ord.exchange}) @ ₹${ord.price.toLocaleString(
          'en-IN',
          { minimumFractionDigits: 2 }
        )}`,
        type: ord.status === 'EXECUTED' ? 'success' : 'info',
      })
    );

    return {
      order: ord,
      orders: outcome.state.orders,
      transactions: outcome.state.transactions,
    };
  }
);

export const cancelPendingOrder = createAsyncThunk(
  'orders/cancelPendingOrder',
  async (orderId, { getState, dispatch, rejectWithValue }) => {
    const state = getState();

    if (!isMockMode()) {
      try {
        const res = await orderService.cancelOrder(orderId);
        let nextOrders = Array.isArray(res?.orders) ? res.orders : null;
        let nextTransactions = Array.isArray(res?.transactions)
          ? res.transactions
          : null;

        if (res?.wallet) dispatch(setWalletState(res.wallet));
        if (Array.isArray(res?.holdings)) dispatch(setHoldings(res.holdings));

        if (!res?.wallet || !Array.isArray(res?.holdings) || !nextOrders) {
          const snapshot = await fetchBackendAccountSnapshot();
          dispatch(setWalletState(snapshot.wallet));
          dispatch(setHoldings(snapshot.holdings));
          nextOrders = snapshot.orders;
          nextTransactions = snapshot.transactions;
        }

        dispatch(
          addNotification({
            title: 'Order Cancelled',
            message: `Cancelled order ${orderId}.`,
            type: 'info',
          })
        );

        return {
          orders: nextOrders,
          transactions: nextTransactions ?? state.orders.transactions,
        };
      } catch (err) {
        return rejectWithValue(err.message || 'Failed to cancel order.');
      }
    }

    const userId = state.auth.user?.id;
    const snapshot = getAccountSnapshot(state);
    const outcome = cancelPaperOrder(snapshot, orderId);

    if (!outcome.ok) {
      return rejectWithValue(outcome.error);
    }

    syncDemoStateToStore(dispatch, userId, outcome.state);

    dispatch(
      addNotification({
        title: 'Order Cancelled',
        message: `Cancelled ${outcome.order.side} limit order for ${outcome.order.quantity} ${outcome.order.symbol} (${outcome.order.exchange}).`,
        type: 'info',
      })
    );

    return {
      orders: outcome.state.orders,
      transactions: outcome.state.transactions,
    };
  }
);

export const evaluatePendingLimitOrders = createAsyncThunk(
  'orders/evaluatePending',
  async (_, { getState, dispatch }) => {
    if (!isMockMode()) {
      await dispatch(hydrateAccountFromBackend());
      return null;
    }

    const state = getState();
    const userId = state.auth.user?.id;
    const snapshot = getAccountSnapshot(state);

    const { state: nextState, executedOrders } = matchPendingLimitOrders(
      snapshot,
      state.market.stocks
    );

    if (executedOrders.length === 0) {
      return null;
    }

    syncDemoStateToStore(dispatch, userId, nextState);

    executedOrders.forEach((ord) => {
      dispatch(
        addNotification({
          title: 'Limit Order Executed',
          message: `${ord.side} ${ord.quantity} ${ord.symbol} (${ord.exchange}) filled @ ₹${ord.price.toLocaleString(
            'en-IN',
            { minimumFractionDigits: 2 }
          )}`,
          type: 'success',
        })
      );
    });

    return {
      orders: nextState.orders,
      transactions: nextState.transactions,
      lastExecuted: executedOrders[executedOrders.length - 1],
    };
  }
);

export const resetPaperTradingAccount = createAsyncThunk(
  'orders/resetPaperTradingAccount',
  async (_, { getState, dispatch, rejectWithValue }) => {
    if (!isMockMode()) {
      try {
        const res = await walletService.resetVirtualWallet();
        if (res?.wallet) {
          dispatch(setWalletState(res.wallet));
        }
        if (Array.isArray(res?.holdings)) {
          dispatch(setHoldings(res.holdings));
        } else {
          dispatch(clearPortfolio());
        }
        const orders = Array.isArray(res?.orders) ? res.orders : [];
        const transactions = Array.isArray(res?.transactions) ? res.transactions : [];
        if (!res?.wallet) {
          const snapshot = await fetchBackendAccountSnapshot();
          dispatch(setWalletState(snapshot.wallet));
          dispatch(setHoldings(snapshot.holdings));
          return { orders: snapshot.orders, transactions: snapshot.transactions };
        }
        dispatch(
          addNotification({
            title: 'Virtual Account Reset',
            message: 'Account reset completed on server.',
            type: 'info',
          })
        );
        return { orders, transactions };
      } catch (err) {
        return rejectWithValue(err.message || 'Failed to reset virtual account.');
      }
    }

    const userId = getState().auth.user?.id;
    dispatch(resetWalletOnly());
    dispatch(clearPortfolio());

    if (userId) {
      const resetWallet = {
        initialBalance: getState().wallet.initialBalance,
        availableBalance: getState().wallet.availableBalance,
        reservedBalance: 0,
        realizedPnL: 0,
        currency: 'INR',
        capitalGranted: true,
      };
      saveUserAccountData(userId, {
        wallet: resetWallet,
        holdings: [],
        orders: [],
        transactions: [],
      });
    }

    dispatch(
      addNotification({
        title: 'Virtual Account Reset',
        message: 'Wallet restored to ₹10,00,000. Holdings and order history cleared.',
        type: 'info',
      })
    );
    return { orders: [], transactions: [] };
  }
);

const ordersSlice = createSlice({
  name: 'orders',
  initialState: {
    items: initialData.orders,
    transactions: initialData.transactions,
    lastFeedback: null,
    loading: false,
    error: null,
  },
  reducers: {
    dismissOrderFeedback(state) {
      state.lastFeedback = null;
      state.error = null;
    },
    clearOrderError(state) {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    const hydrateFromPayload = (state, action) => {
      const nextOrders = action.payload?.accountData?.orders ?? action.payload?.orders;
      const nextTransactions =
        action.payload?.accountData?.transactions ?? action.payload?.transactions;
      if (Array.isArray(nextOrders)) state.items = nextOrders;
      if (Array.isArray(nextTransactions)) state.transactions = nextTransactions;
      state.lastFeedback = null;
      state.error = null;
    };

    builder
      .addCase(loginUser.fulfilled, hydrateFromPayload)
      .addCase(registerUser.fulfilled, hydrateFromPayload)
      .addCase(loginQuickDemo.fulfilled, hydrateFromPayload)
      .addCase(hydrateAccountFromBackend.fulfilled, hydrateFromPayload)
      .addCase(logoutUserThunk.fulfilled, (state) => {
        state.items = [];
        state.transactions = [];
        state.lastFeedback = null;
        state.error = null;
      })
      .addCase(placePaperOrder.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(placePaperOrder.fulfilled, (state, action) => {
        state.loading = false;
        if (Array.isArray(action.payload.orders)) {
          state.items = action.payload.orders;
        }
        if (Array.isArray(action.payload.transactions)) {
          state.transactions = action.payload.transactions;
        }
        state.lastFeedback = action.payload.order;
      })
      .addCase(placePaperOrder.rejected, (state, action) => {
        state.loading = false;
        if (Array.isArray(action.payload?.orders)) {
          state.items = action.payload.orders;
        } else if (action.payload?.rejectedOrder) {
          state.items.unshift(action.payload.rejectedOrder);
        }
        state.error = action.payload?.message || action.payload || action.error.message;
      })
      .addCase(cancelPendingOrder.fulfilled, (state, action) => {
        state.items = action.payload.orders;
        state.transactions = action.payload.transactions;
      })
      .addCase(cancelPendingOrder.rejected, (state, action) => {
        state.error = action.payload || action.error.message;
      })
      .addCase(evaluatePendingLimitOrders.fulfilled, (state, action) => {
        if (!action.payload) return;
        state.items = action.payload.orders;
        state.transactions = action.payload.transactions;
        if (action.payload.lastExecuted) {
          state.lastFeedback = action.payload.lastExecuted;
        }
      })
      .addCase(resetPaperTradingAccount.fulfilled, (state, action) => {
        state.items = action.payload?.orders || [];
        state.transactions = action.payload?.transactions || [];
        state.lastFeedback = null;
        state.error = null;
      })
      .addCase(resetPaperTradingAccount.rejected, (state, action) => {
        state.error = action.payload || action.error.message;
      });
  },
});

export const { dismissOrderFeedback, clearOrderError } = ordersSlice.actions;

export default ordersSlice.reducer;
