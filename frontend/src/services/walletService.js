import apiClient, { isMockMode } from './apiClient.js';
import { MOCK_INITIAL_WALLET } from './mockData.js';

/**
 * Virtual Wallet Service
 * Note: Strictly virtual paper trading capital only. No deposits, withdrawals, or payouts exist.
 */
export const walletService = {
  async getWallet() {
    if (isMockMode()) {
      return { wallet: { ...MOCK_INITIAL_WALLET }, source: 'SIMULATED' };
    }
    return apiClient.get('/wallet');
  },

  async resetVirtualWallet() {
    if (isMockMode()) {
      return { wallet: { ...MOCK_INITIAL_WALLET }, source: 'SIMULATED' };
    }
    return apiClient.post('/wallet/reset');
  },
};
