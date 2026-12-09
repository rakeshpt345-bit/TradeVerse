import { configureStore } from '@reduxjs/toolkit';
import authReducer from './features/authSlice.js';
import marketReducer from './features/marketSlice.js';
import ordersReducer from './features/ordersSlice.js';
import portfolioReducer from './features/portfolioSlice.js';
import walletReducer from './features/walletSlice.js';
import watchlistReducer from './features/watchlistSlice.js';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    wallet: walletReducer,
    market: marketReducer,
    portfolio: portfolioReducer,
    orders: ordersReducer,
    watchlist: watchlistReducer,
  },
});

export default store;
