import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { isMockMode } from '../../services/apiClient.js';
import { marketService } from '../../services/marketService.js';
import { MOCK_INDICES, MOCK_STOCKS } from '../../services/mockData.js';
import { roundMoney } from '../../utils/money.js';
import { evaluatePendingLimitOrders } from './ordersSlice.js';

function enrichInitialStocks(stocks) {
  return (stocks || []).map((s) => ({
    ...s,
    prices: s.prices || {
      NSE: s.price,
      BSE: roundMoney(s.price * 1.0005),
    },
  }));
}

export const fetchMarketData = createAsyncThunk('market/fetchAll', async () => {
  const [indicesRes, stocksRes] = await Promise.all([
    marketService.getIndices(),
    marketService.getStocks(),
  ]);
  return {
    indices: indicesRes?.indices || [],
    stocks: enrichInitialStocks(stocksRes?.stocks || []),
    timestamp: stocksRes?.timestamp || new Date().toISOString(),
    source: stocksRes?.source || (isMockMode() ? 'SIMULATED' : 'BACKEND'),
  };
});

/**
 * Updates simulated market prices and immediately reevaluates pending limit orders.
 */
export const applySimulatedMarketStep = createAsyncThunk(
  'market/simulatedStep',
  async (customTick, { dispatch }) => {
    if (customTick && customTick.symbol) {
      dispatch(updateSimulatedStockPrice(customTick));
    } else {
      dispatch(applySimulatedTick());
    }
    await dispatch(evaluatePendingLimitOrders());
  }
);

const marketSlice = createSlice({
  name: 'market',
  initialState: {
    indices: isMockMode() ? MOCK_INDICES : [],
    stocks: isMockMode() ? enrichInitialStocks(MOCK_STOCKS) : [],
    selectedSymbol: 'RELIANCE',
    selectedExchange: 'NSE',
    activeTimeframe: '1D',
    liveSimulation: false,
    dataSource: isMockMode() ? 'SIMULATED' : 'BACKEND',
    lastUpdated: new Date().toISOString(),
    loading: false,
    error: null,
  },
  reducers: {
    setSelectedSymbol(state, action) {
      state.selectedSymbol = String(action.payload || '').toUpperCase();
    },
    setSelectedExchange(state, action) {
      const nextEx = String(action.payload || 'NSE').toUpperCase();
      if (nextEx === 'NSE' || nextEx === 'BSE') {
        state.selectedExchange = nextEx;
      }
    },
    setActiveTimeframe(state, action) {
      state.activeTimeframe = action.payload;
    },
    toggleLiveSimulation(state) {
      state.liveSimulation = !state.liveSimulation;
    },
    updateSimulatedStockPrice(state, action) {
      const { symbol, exchange, price } = action.payload || {};
      const target = state.stocks.find((s) => s.symbol === String(symbol || '').toUpperCase());
      const cleanPrice = roundMoney(price);
      if (!target || cleanPrice <= 0) return;

      if (!target.prices) {
        target.prices = { NSE: target.price, BSE: target.price };
      }
      if (exchange === 'NSE' || exchange === 'BSE') {
        target.prices[exchange] = cleanPrice;
        if (exchange === 'NSE') {
          target.price = cleanPrice;
        }
      } else {
        target.prices.NSE = cleanPrice;
        target.prices.BSE = cleanPrice;
        target.price = cleanPrice;
      }

      target.change = roundMoney(target.price - target.prevClose);
      target.changePercent = roundMoney((target.change / target.prevClose) * 100);
      target.high = Math.max(target.high, target.price);
      target.low = Math.min(target.low, target.price);
      state.lastUpdated = new Date().toISOString();
    },
    applySimulatedTick(state) {
      if (!state.liveSimulation) return;
      state.stocks = state.stocks.map((stock) => {
        const deltaPct = (Math.random() - 0.495) * 0.004;
        const nextNse = roundMoney(Math.max(10, (stock.prices?.NSE ?? stock.price) * (1 + deltaPct)));
        const nextBse = roundMoney(
          Math.max(10, nextNse * (1 + (Math.random() - 0.5) * 0.0012))
        );
        const nextChange = roundMoney(nextNse - stock.prevClose);
        const nextChangePct = roundMoney((nextChange / stock.prevClose) * 100);
        return {
          ...stock,
          price: nextNse,
          prices: { NSE: nextNse, BSE: nextBse },
          change: nextChange,
          changePercent: nextChangePct,
          high: Math.max(stock.high, nextNse),
          low: Math.min(stock.low, nextNse),
        };
      });
      state.indices = state.indices.map((idx) => {
        const deltaPct = (Math.random() - 0.495) * 0.0014;
        const nextVal = roundMoney(idx.value * (1 + deltaPct));
        const nextChg = roundMoney(nextVal - idx.prevClose);
        const nextChgPct = roundMoney((nextChg / idx.prevClose) * 100);
        return {
          ...idx,
          value: nextVal,
          change: nextChg,
          changePercent: nextChgPct,
          sparkline: [...idx.sparkline.slice(1), nextVal],
        };
      });
      state.lastUpdated = new Date().toISOString();
    },
    applySocketPriceUpdate(state, action) {
      const { symbol, exchange, price, high, low, volume, change, changePercent, timestamp } =
        action.payload || {};
      if (!symbol || typeof price !== 'number') return;
      const target = state.stocks.find((s) => s.symbol === symbol);
      if (target) {
        if (!target.prices) target.prices = { NSE: target.price, BSE: target.price };
        if (exchange === 'NSE' || exchange === 'BSE') {
          target.prices[exchange] = roundMoney(price);
        } else {
          target.prices.NSE = roundMoney(price);
          target.prices.BSE = roundMoney(price);
        }
        target.price = target.prices.NSE;
        if (typeof change === 'number') target.change = change;
        if (typeof changePercent === 'number') target.changePercent = changePercent;
        if (typeof high === 'number') target.high = Math.max(target.high || high, high);
        if (typeof low === 'number') target.low = Math.min(target.low || low, low);
        if (typeof volume === 'number') target.volume = volume;
        state.lastUpdated = timestamp || new Date().toISOString();
      }
    },
    applySocketIndexUpdate(state, action) {
      const { id, symbol, name, value, change, changePercent, timestamp } =
        action.payload || {};
      if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return;

      const lookupId = id ? String(id).toUpperCase() : null;
      const lookupName = symbol || name ? String(symbol || name).toUpperCase() : null;

      const target = state.indices.find(
        (idx) =>
          (lookupId && String(idx.id || '').toUpperCase() === lookupId) ||
          (lookupName &&
            (String(idx.name || '').toUpperCase() === lookupName ||
              String(idx.symbol || '').toUpperCase() === lookupName))
      );

      if (!target) return;

      const nextValue = roundMoney(value);
      target.value = nextValue;

      if (typeof change === 'number' && Number.isFinite(change)) {
        target.change = roundMoney(change);
      } else if (typeof target.prevClose === 'number' && target.prevClose > 0) {
        target.change = roundMoney(nextValue - target.prevClose);
      }

      if (typeof changePercent === 'number' && Number.isFinite(changePercent)) {
        target.changePercent = roundMoney(changePercent);
      } else if (typeof target.prevClose === 'number' && target.prevClose > 0) {
        target.changePercent = roundMoney((target.change / target.prevClose) * 100);
      }

      if (Array.isArray(target.sparkline)) {
        target.sparkline =
          target.sparkline.length >= 16
            ? [...target.sparkline.slice(1), nextValue]
            : [...target.sparkline, nextValue];
      } else {
        target.sparkline = [nextValue];
      }

      state.lastUpdated = timestamp || new Date().toISOString();
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchMarketData.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchMarketData.fulfilled, (state, action) => {
        state.loading = false;
        state.indices = action.payload.indices;
        state.stocks = action.payload.stocks;
        state.lastUpdated = action.payload.timestamp;
        state.dataSource = action.payload.source;
      })
      .addCase(fetchMarketData.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message;
      });
  },
});

export const {
  setSelectedSymbol,
  setSelectedExchange,
  setActiveTimeframe,
  toggleLiveSimulation,
  updateSimulatedStockPrice,
  applySimulatedTick,
  applySocketPriceUpdate,
  applySocketIndexUpdate,
} = marketSlice.actions;

export default marketSlice.reducer;
