import { createSlice } from '@reduxjs/toolkit';
import { isMockMode } from '../../services/apiClient.js';
import { INITIAL_VIRTUAL_BALANCE } from '../../utils/constants.js';
import { loadSavedSession, loadUserAccountData } from '../../utils/storage.js';
import { hydrateAccountFromBackend } from './accountHydration.js';
import { loginQuickDemo, loginUser, logoutUserThunk, registerUser } from './authSlice.js';

const EMPTY_WALLET = {
  initialBalance: 0,
  availableBalance: 0,
  reservedBalance: 0,
  realizedPnL: 0,
  currency: 'INR',
  capitalGranted: false,
};

function getInitialWallet() {
  if (!isMockMode()) return EMPTY_WALLET;
  const session = loadSavedSession();
  if (!session?.user?.id || session.authMode !== 'DEMO_LOCAL') {
    return EMPTY_WALLET;
  }
  return loadUserAccountData(session.user.id).wallet;
}

function normalizeWallet(w) {
  if (!w) return EMPTY_WALLET;
  return {
    initialBalance: Number(w.initialBalance ?? INITIAL_VIRTUAL_BALANCE),
    availableBalance: Number(w.availableBalance ?? w.balance ?? 0),
    reservedBalance: Number(w.reservedBalance ?? 0),
    realizedPnL: Number(w.realizedPnL ?? 0),
    currency: w.currency || 'INR',
    capitalGranted: Boolean(w.capitalGranted ?? true),
  };
}

const walletSlice = createSlice({
  name: 'wallet',
  initialState: {
    ...getInitialWallet(),
    loading: false,
    error: null,
  },
  reducers: {
    setWalletState(state, action) {
      Object.assign(state, normalizeWallet(action.payload));
    },
    resetWalletOnly(state) {
      state.initialBalance = INITIAL_VIRTUAL_BALANCE;
      state.availableBalance = INITIAL_VIRTUAL_BALANCE;
      state.reservedBalance = 0;
      state.realizedPnL = 0;
      state.capitalGranted = true;
    },
  },
  extraReducers: (builder) => {
    const hydrateFromPayload = (state, action) => {
      const w = action.payload?.accountData?.wallet || action.payload?.wallet;
      if (w) {
        Object.assign(state, normalizeWallet(w));
      }
    };
    builder
      .addCase(loginUser.fulfilled, hydrateFromPayload)
      .addCase(registerUser.fulfilled, hydrateFromPayload)
      .addCase(loginQuickDemo.fulfilled, hydrateFromPayload)
      .addCase(hydrateAccountFromBackend.fulfilled, hydrateFromPayload)
      .addCase(logoutUserThunk.fulfilled, (state) => {
        Object.assign(state, EMPTY_WALLET);
      });
  },
});

export const { setWalletState, resetWalletOnly } = walletSlice.actions;

export default walletSlice.reducer;
