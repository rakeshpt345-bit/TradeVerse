import {
  BACKEND_SUPPORTED_TIMEFRAMES,
  INDEX_SUPPORTED_TIMEFRAMES,
} from '../utils/constants.js';
import apiClient, { isMockMode } from './apiClient.js';
import {
  generateCandlestickSeries,
  generateIndexCandlestickSeries,
  getStockPrice,
  MOCK_INDICES,
  MOCK_STOCKS,
} from './mockData.js';

const INDEX_ALIASES = {
  NIFTY50: 'NIFTY50',
  NIFTY: 'NIFTY50',
  'NIFTY 50': 'NIFTY50',
  'NIFTY-50': 'NIFTY50',
  NIFTY_50: 'NIFTY50',
  SENSEX: 'SENSEX',
  BSESENSEX: 'SENSEX',
  'BSE SENSEX': 'SENSEX',
  'BSE-SENSEX': 'SENSEX',
  SENSEX30: 'SENSEX',
  BANKNIFTY: 'BANKNIFTY',
  'BANK NIFTY': 'BANKNIFTY',
  'BANK-NIFTY': 'BANKNIFTY',
  NIFTYBANK: 'BANKNIFTY',
  'NIFTY BANK': 'BANKNIFTY',
  'NIFTY-BANK': 'BANKNIFTY',
  BANK_NIFTY: 'BANKNIFTY',
};

const DETAIL_CACHE_TTL_MS = 4000;
const indexDetailsCache = new Map();
const stockDetailsCache = new Map();
const seededCandleCache = new Map();

function readFreshCache(cache, key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.savedAt > DETAIL_CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return entry.value;
}

export function resolveIndexId(indexId) {
  const normalized = String(indexId || '')
    .trim()
    .toUpperCase();
  return INDEX_ALIASES[normalized] || normalized;
}

export const marketService = {
  clearCache() {
    indexDetailsCache.clear();
    stockDetailsCache.clear();
    seededCandleCache.clear();
  },

  async getIndices() {
    if (isMockMode()) {
      return {
        indices: MOCK_INDICES,
        source: 'SIMULATED',
        timestamp: new Date().toISOString(),
      };
    }
    return apiClient.get('/market/indices');
  },

  async getIndexDetails(indexId, { force = false } = {}) {
    const resolved = resolveIndexId(indexId);
    if (!resolved) {
      const err = new Error('Index identifier is required.');
      err.status = 400;
      err.code = 'INVALID_INDEX';
      throw err;
    }

    if (isMockMode()) {
      const found = MOCK_INDICES.find((idx) => idx.id === resolved);
      if (!found) {
        const err = new Error(`Market index "${indexId}" was not found.`);
        err.status = 404;
        err.code = 'INDEX_NOT_FOUND';
        err.isNotFound = true;
        throw err;
      }
      return {
        index: {
          ...found,
          candles: generateIndexCandlestickSeries(found.id, '1D', found.value),
          dataSource: 'SIMULATED',
        },
        source: 'SIMULATED',
        timestamp: new Date().toISOString(),
      };
    }

    if (!force) {
      const cached = readFreshCache(indexDetailsCache, resolved);
      if (cached) return cached;
    }

    const res = await apiClient.get(`/market/indices/${encodeURIComponent(resolved)}`);
    indexDetailsCache.set(resolved, { value: res, savedAt: Date.now() });

    // Seed 1D index candle cache cleanly so IndexDetails + InteractiveChartWorkspace avoid a duplicate 1D request
    if (Array.isArray(res?.index?.candles) && res.index.candles.length > 0) {
      seededCandleCache.set(`INDEX:${resolved}:1D`, {
        value: {
          candles: res.index.candles,
          source: res.source || 'SIMULATED',
          timestamp: res.timestamp || new Date().toISOString(),
        },
        savedAt: Date.now(),
      });
    }
    return res;
  },

  async getIndexCandles(indexId, timeframe = '1D', currentValue, { force = false } = {}) {
    const resolved = resolveIndexId(indexId);
    if (!resolved) {
      const err = new Error('Index identifier is required.');
      err.status = 400;
      err.code = 'INVALID_INDEX';
      throw err;
    }

    if (!INDEX_SUPPORTED_TIMEFRAMES.includes(timeframe)) {
      const err = new Error(
        `Timeframe "${timeframe}" is not supported for market indices.`
      );
      err.status = 400;
      err.code = 'TIMEFRAME_UNSUPPORTED';
      throw err;
    }

    if (isMockMode()) {
      const found = MOCK_INDICES.find((idx) => idx.id === resolved);
      if (!found && typeof currentValue !== 'number') {
        const err = new Error(`Market index "${indexId}" was not found.`);
        err.status = 404;
        err.code = 'INDEX_NOT_FOUND';
        err.isNotFound = true;
        throw err;
      }
      const val = typeof currentValue === 'number' ? currentValue : found.value;
      return {
        candles: generateIndexCandlestickSeries(resolved, timeframe, val),
        source: 'SIMULATED',
        timestamp: new Date().toISOString(),
      };
    }

    const cacheKey = `INDEX:${resolved}:${timeframe}`;
    if (!force) {
      const cached = readFreshCache(seededCandleCache, cacheKey);
      if (cached) return cached;
    }

    const res = await apiClient.get(`/market/indices/${encodeURIComponent(resolved)}/candles`, {
      params: { timeframe },
    });
    seededCandleCache.set(cacheKey, { value: res, savedAt: Date.now() });
    return res;
  },

  async getStocks({ exchange = 'ALL', query = '', sector = 'All Sectors' } = {}) {
    if (isMockMode()) {
      const q = query.trim().toLowerCase();
      const filtered = MOCK_STOCKS.filter((s) => {
        const matchesExchange =
          exchange === 'ALL' || s.exchanges.includes(exchange) || s.defaultExchange === exchange;
        const matchesSector = sector === 'All Sectors' || s.sector === sector;
        const matchesQuery =
          !q ||
          s.symbol.toLowerCase().includes(q) ||
          s.name.toLowerCase().includes(q) ||
          s.sector.toLowerCase().includes(q);
        return matchesExchange && matchesSector && matchesQuery;
      });
      return {
        stocks: filtered,
        source: 'SIMULATED',
        timestamp: new Date().toISOString(),
      };
    }
    return apiClient.get('/market/stocks', { params: { exchange, query, sector } });
  },

  async getStockDetails(symbol, exchange = 'NSE', { force = false } = {}) {
    const normalizedSymbol = String(symbol || '').trim().toUpperCase();
    const normalizedExchange = String(exchange || 'NSE').trim().toUpperCase();

    if (!normalizedSymbol) {
      const err = new Error('Stock symbol is required.');
      err.status = 400;
      err.code = 'INVALID_SYMBOL';
      throw err;
    }

    if (isMockMode()) {
      const stock = MOCK_STOCKS.find((s) => s.symbol === normalizedSymbol);
      if (!stock) {
        const err = new Error(`Stock "${normalizedSymbol}" was not found.`);
        err.status = 404;
        err.code = 'STOCK_NOT_FOUND';
        err.isNotFound = true;
        throw err;
      }
      return {
        stock: {
          ...stock,
          activeExchange: normalizedExchange,
          price: getStockPrice(stock, normalizedExchange),
        },
        source: 'SIMULATED',
        timestamp: new Date().toISOString(),
      };
    }

    const cacheKey = `${normalizedSymbol}:${normalizedExchange}`;
    if (!force) {
      const cached = readFreshCache(stockDetailsCache, cacheKey);
      if (cached) return cached;
    }

    const res = await apiClient.get(`/market/stocks/${encodeURIComponent(normalizedSymbol)}`, {
      params: { exchange: normalizedExchange },
    });
    stockDetailsCache.set(cacheKey, { value: res, savedAt: Date.now() });

    if (Array.isArray(res?.stock?.candles) && res.stock.candles.length > 0) {
      seededCandleCache.set(`STOCK:${cacheKey}:1D`, {
        value: {
          candles: res.stock.candles,
          source: res.source || 'SIMULATED',
          timestamp: res.timestamp || new Date().toISOString(),
        },
        savedAt: Date.now(),
      });
    }
    return res;
  },

  async getCandles(symbol, timeframe = '1D', exchangeOrPrice = 'NSE', maybePrice, options = {}) {
    const normalizedSymbol = String(symbol || '').trim().toUpperCase();
    const exchange =
      exchangeOrPrice === 'NSE' || exchangeOrPrice === 'BSE' ? exchangeOrPrice : 'NSE';
    const currentPrice =
      typeof exchangeOrPrice === 'number' ? exchangeOrPrice : maybePrice;

    if (isMockMode()) {
      const stock = MOCK_STOCKS.find((s) => s.symbol === normalizedSymbol);
      if (!stock && typeof currentPrice !== 'number') {
        const err = new Error(`Candlestick data unavailable: "${normalizedSymbol}" not found.`);
        err.status = 404;
        err.code = 'STOCK_NOT_FOUND';
        err.isNotFound = true;
        throw err;
      }

      if (!BACKEND_SUPPORTED_TIMEFRAMES.includes(timeframe)) {
        const err = new Error(
          `Timeframe "${timeframe}" is not supported by the current market data provider.`
        );
        err.status = 400;
        err.code = 'TIMEFRAME_UNSUPPORTED';
        throw err;
      }

      const price =
        typeof currentPrice === 'number' ? currentPrice : getStockPrice(stock, exchange);
      return {
        candles: generateCandlestickSeries(normalizedSymbol, timeframe, price),
        source: 'SIMULATED',
        timestamp: new Date().toISOString(),
      };
    }

    if (!BACKEND_SUPPORTED_TIMEFRAMES.includes(timeframe)) {
      const err = new Error(
        `Historical ${timeframe} data is not provided by the current backend market feed.`
      );
      err.status = 400;
      err.code = 'TIMEFRAME_UNSUPPORTED';
      throw err;
    }

    const cacheKey = `STOCK:${normalizedSymbol}:${exchange}:${timeframe}`;
    if (!options?.force) {
      const cached = readFreshCache(seededCandleCache, cacheKey);
      if (cached) return cached;
    }

    const res = await apiClient.get(
      `/market/stocks/${encodeURIComponent(normalizedSymbol)}/candles`,
      { params: { timeframe, exchange } }
    );
    seededCandleCache.set(cacheKey, { value: res, savedAt: Date.now() });
    return res;
  },
};
