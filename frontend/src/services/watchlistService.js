import apiClient, { isMockMode } from './apiClient.js';

export const watchlistService = {
  async getWatchlist() {
    if (isMockMode()) {
      return { items: [], source: 'SIMULATED' };
    }
    return apiClient.get('/watchlist');
  },

  async addItem({ symbol, exchange = 'NSE' }) {
    if (isMockMode()) {
      return { item: { symbol, exchange }, source: 'SIMULATED' };
    }
    return apiClient.post('/watchlist', { symbol, exchange });
  },

  async removeItem({ symbol, exchange = 'NSE' }) {
    if (isMockMode()) {
      return { symbol, exchange, source: 'SIMULATED' };
    }
    return apiClient.delete(`/watchlist/${encodeURIComponent(symbol)}`, {
      params: { exchange },
    });
  },
};
