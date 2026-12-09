import { createAsyncThunk } from '@reduxjs/toolkit';
import { orderService } from '../../services/orderService.js';
import { portfolioService } from '../../services/portfolioService.js';
import { walletService } from '../../services/walletService.js';
import { watchlistService } from '../../services/watchlistService.js';

export async function fetchBackendAccountSnapshot() {
  const [walletRes, portfolioRes, ordersRes, watchlistRes] = await Promise.all([
    walletService.getWallet(),
    portfolioService.getHoldings(),
    orderService.getOrders(),
    watchlistService.getWatchlist(),
  ]);

  let transactions = ordersRes?.transactions;
  if (!Array.isArray(transactions)) {
    try {
      const txnRes = await orderService.getTransactions();
      transactions = txnRes?.transactions || [];
    } catch {
      transactions = [];
    }
  }

  return {
    wallet: walletRes?.wallet || walletRes,
    holdings: portfolioRes?.holdings || [],
    orders: ordersRes?.orders || [],
    transactions,
    watchlist: watchlistRes?.items || watchlistRes?.symbols || [],
  };
}

export const hydrateAccountFromBackend = createAsyncThunk(
  'account/hydrateFromBackend',
  async (_, { rejectWithValue }) => {
    try {
      return await fetchBackendAccountSnapshot();
    } catch (err) {
      return rejectWithValue(err.message || 'Failed to sync account with server.');
    }
  }
);
