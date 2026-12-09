import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { isMockMode } from '../../services/apiClient.js';
import { watchlistService } from '../../services/watchlistService.js';
import { createHoldingKey } from '../../utils/money.js';
import {
  loadSavedSession,
  loadUserAccountData,
  saveUserAccountData,
} from '../../utils/storage.js';
import { hydrateAccountFromBackend } from './accountHydration.js';
import { loginQuickDemo, loginUser, logoutUserThunk, registerUser } from './authSlice.js';

function normalizeEntries(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => {
      if (typeof item === 'string') {
        const symbol = item.toUpperCase();
        return { key: createHoldingKey(symbol, 'NSE'), symbol, exchange: 'NSE' };
      }
      if (item && item.symbol) {
        const symbol = String(item.symbol).toUpperCase();
        const exchange = String(item.exchange || 'NSE').toUpperCase();
        return { key: createHoldingKey(symbol, exchange), symbol, exchange };
      }
      return null;
    })
    .filter(Boolean);
}

function getInitialWatchlist() {
  if (!isMockMode()) return [];
  const session = loadSavedSession();
  if (!session?.user?.id || session.authMode !== 'DEMO_LOCAL') return [];
  return normalizeEntries(loadUserAccountData(session.user.id).watchlist);
}

function persistDemoWatchlist(userId, items) {
  if (isMockMode() && userId) {
    saveUserAccountData(userId, { watchlist: items });
  }
}

function parseWatchPayload(payload) {
  const obj = typeof payload === 'string' ? { symbol: payload, exchange: 'NSE' } : payload;
  const symbol = String(obj?.symbol || '').toUpperCase();
  const exchange = String(obj?.exchange || 'NSE').toUpperCase();
  return { symbol, exchange, key: createHoldingKey(symbol, exchange) };
}

export const addToWatchlist = createAsyncThunk(
  'watchlist/add',
  async (payload, { getState, rejectWithValue }) => {
    const entry = parseWatchPayload(payload);
    if (!entry.symbol) return rejectWithValue('Invalid stock symbol.');
    if (!isMockMode()) {
      const res = await watchlistService.addItem({
        symbol: entry.symbol,
        exchange: entry.exchange,
      });
      return {
        entry,
        items: Array.isArray(res?.items) ? normalizeEntries(res.items) : null,
      };
    }
    const userId = getState().auth.user?.id;
    return { entry, userId };
  }
);

export const removeFromWatchlist = createAsyncThunk(
  'watchlist/remove',
  async (payload, { getState }) => {
    const obj =
      typeof payload === 'string'
        ? { symbol: payload, exchange: null }
        : payload;
    const symbol = String(obj?.symbol || '').toUpperCase();
    const exchange = obj?.exchange ? String(obj.exchange).toUpperCase() : null;

    if (!isMockMode()) {
      const res = await watchlistService.removeItem({
        symbol,
        exchange: exchange || 'NSE',
      });
      return {
        symbol,
        exchange,
        items: Array.isArray(res?.items) ? normalizeEntries(res.items) : null,
      };
    }
    const userId = getState().auth.user?.id;
    return { symbol, exchange, userId };
  }
);

export const toggleWatchlist = createAsyncThunk(
  'watchlist/toggle',
  async (payload, { getState, dispatch }) => {
    const entry = parseWatchPayload(payload);
    const exists = getState().watchlist.items.some((item) => item.key === entry.key);
    if (exists) {
      await dispatch(
        removeFromWatchlist({ symbol: entry.symbol, exchange: entry.exchange })
      );
    } else {
      await dispatch(
        addToWatchlist({ symbol: entry.symbol, exchange: entry.exchange })
      );
    }
    return entry;
  }
);

const watchlistSlice = createSlice({
  name: 'watchlist',
  initialState: {
    items: getInitialWatchlist(),
  },
  reducers: {},
  extraReducers: (builder) => {
    const hydrateFromPayload = (state, action) => {
      const list = action.payload?.accountData?.watchlist ?? action.payload?.watchlist;
      if (Array.isArray(list)) {
        state.items = normalizeEntries(list);
      }
    };
    builder
      .addCase(loginUser.fulfilled, hydrateFromPayload)
      .addCase(registerUser.fulfilled, hydrateFromPayload)
      .addCase(loginQuickDemo.fulfilled, hydrateFromPayload)
      .addCase(hydrateAccountFromBackend.fulfilled, hydrateFromPayload)
      .addCase(logoutUserThunk.fulfilled, (state) => {
        state.items = [];
      })
      .addCase(addToWatchlist.fulfilled, (state, action) => {
        if (action.payload.items) {
          state.items = action.payload.items;
          return;
        }
        const { entry, userId } = action.payload;
        if (!state.items.some((item) => item.key === entry.key)) {
          state.items.push(entry);
          persistDemoWatchlist(userId, state.items);
        }
      })
      .addCase(removeFromWatchlist.fulfilled, (state, action) => {
        if (action.payload.items) {
          state.items = action.payload.items;
          return;
        }
        const { symbol, exchange, userId } = action.payload;
        state.items = state.items.filter((item) =>
          exchange
            ? !(item.symbol === symbol && item.exchange === exchange)
            : item.symbol !== symbol
        );
        persistDemoWatchlist(userId, state.items);
      });
  },
});

export default watchlistSlice.reducer;
