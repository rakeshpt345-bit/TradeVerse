import { createSlice } from '@reduxjs/toolkit';
import { isMockMode } from '../../services/apiClient.js';
import { loadSavedSession, loadUserAccountData } from '../../utils/storage.js';
import { hydrateAccountFromBackend } from './accountHydration.js';
import { loginQuickDemo, loginUser, logoutUserThunk, registerUser } from './authSlice.js';

function getInitialHoldings() {
  if (!isMockMode()) return [];
  const session = loadSavedSession();
  if (!session?.user?.id || session.authMode !== 'DEMO_LOCAL') return [];
  return loadUserAccountData(session.user.id).holdings || [];
}

const portfolioSlice = createSlice({
  name: 'portfolio',
  initialState: {
    holdings: getInitialHoldings(),
    performanceRange: '3M',
  },
  reducers: {
    setHoldings(state, action) {
      state.holdings = Array.isArray(action.payload) ? action.payload : [];
    },
    setPerformanceRange(state, action) {
      state.performanceRange = action.payload;
    },
    clearPortfolio(state) {
      state.holdings = [];
    },
  },
  extraReducers: (builder) => {
    const hydrateFromPayload = (state, action) => {
      const next = action.payload?.accountData?.holdings ?? action.payload?.holdings;
      if (Array.isArray(next)) {
        state.holdings = next;
      }
    };
    builder
      .addCase(loginUser.fulfilled, hydrateFromPayload)
      .addCase(registerUser.fulfilled, hydrateFromPayload)
      .addCase(loginQuickDemo.fulfilled, hydrateFromPayload)
      .addCase(hydrateAccountFromBackend.fulfilled, hydrateFromPayload)
      .addCase(logoutUserThunk.fulfilled, (state) => {
        state.holdings = [];
      });
  },
});

export const { setHoldings, setPerformanceRange, clearPortfolio } =
  portfolioSlice.actions;

export default portfolioSlice.reducer;
