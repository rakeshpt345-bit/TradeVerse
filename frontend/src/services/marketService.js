import apiClient, { isMockMode } from './apiClient.js';
import {
  generateCandlestickSeries,
  getStockPrice,
  MOCK_INDICES,
  MOCK_STOCKS,
} from './mockData.js';

export const marketService = {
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

  async getStockDetails(symbol, exchange = 'NSE') {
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

    return apiClient.get(`/market/stocks/${encodeURIComponent(normalizedSymbol)}`, {
      params: { exchange: normalizedExchange },
    });
  },

  async getCandles(symbol, timeframe = '1D', currentPrice) {
    const normalizedSymbol = String(symbol || '').trim().toUpperCase();
    if (isMockMode()) {
      const stock = MOCK_STOCKS.find((s) => s.symbol === normalizedSymbol);
      if (!stock && typeof currentPrice !== 'number') {
        const err = new Error(`Candlestick data unavailable: "${normalizedSymbol}" not found.`);
        err.status = 404;
        err.code = 'STOCK_NOT_FOUND';
        throw err;
      }
      const price = typeof currentPrice === 'number' ? currentPrice : stock.price;
      return {
        candles: generateCandlestickSeries(normalizedSymbol, timeframe, price),
        source: 'SIMULATED',
        timestamp: new Date().toISOString(),
      };
    }
    return apiClient.get(`/market/stocks/${encodeURIComponent(normalizedSymbol)}/candles`, {
      params: { timeframe },
    });
  },
};
