import apiClient, { isMockMode } from './apiClient.js';

export const portfolioService = {
  async getHoldings() {
    if (isMockMode()) {
      return { holdings: [], source: 'SIMULATED' };
    }
    return apiClient.get('/portfolio');
  },

  async getPerformance(range = '3M') {
    if (isMockMode()) {
      return {
        series: [],
        range,
        source: 'SIMULATED',
      };
    }
    return apiClient.get('/portfolio/performance', { params: { range } });
  },
};
