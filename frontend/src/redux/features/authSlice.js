import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { isMockMode } from '../../services/apiClient.js';
import { authService } from '../../services/authService.js';
import {
  clearSessionStorage,
  loadSavedSession,
  loadUserAccountData,
  saveUserAccountData,
} from '../../utils/storage.js';
import { fetchBackendAccountSnapshot, hydrateAccountFromBackend } from './accountHydration.js';

const initialSession = loadSavedSession();
const initialIsDemo = isMockMode() && initialSession?.authMode === 'DEMO_LOCAL';
const initialAccountData =
  initialIsDemo && initialSession?.user?.id
    ? loadUserAccountData(initialSession.user.id)
    : null;

function formatAuthFailure(err, fallback) {
  if (err?.isRateLimited || err?.status === 429) {
    const scope = err.rateLimitScope ? ` (${err.rateLimitScope})` : '';
    const waitHint = err.retryAfterSeconds ? ` Wait ${err.retryAfterSeconds}s before retrying.` : '';
    const endpointHint = err.endpoint ? ` Endpoint: ${err.endpoint}.` : '';
    return `${err.message || fallback}${scope}${waitHint}${endpointHint}`.trim();
  }
  return err?.message || fallback;
}

export const loginUser = createAsyncThunk(
  'auth/login',
  async (credentials, { rejectWithValue }) => {
    try {
      const session = await authService.login(credentials);
      const accountData = isMockMode()
        ? loadUserAccountData(session.user.id)
        : await fetchBackendAccountSnapshot();
      return { session, accountData };
    } catch (err) {
      return rejectWithValue(formatAuthFailure(err, 'Unable to sign in.'));
    }
  }
);

export const registerUser = createAsyncThunk(
  'auth/register',
  async (payload, { rejectWithValue }) => {
    try {
      const session = await authService.register(payload);
      const accountData = isMockMode()
        ? loadUserAccountData(session.user.id)
        : await fetchBackendAccountSnapshot();
      return { session, accountData };
    } catch (err) {
      return rejectWithValue(formatAuthFailure(err, 'Unable to create account.'));
    }
  }
);

export const loginQuickDemo = createAsyncThunk(
  'auth/loginQuickDemo',
  async (_, { rejectWithValue }) => {
    try {
      const session = await authService.loginQuickDemo();
      const accountData = loadUserAccountData(session.user.id);
      return { session, accountData };
    } catch (err) {
      return rejectWithValue(err.message || 'Unable to start demo session.');
    }
  }
);

export const logoutUserThunk = createAsyncThunk('auth/logout', async () => {
  await authService.logout();
  return true;
});

export const updateUserProfile = createAsyncThunk(
  'auth/updateProfile',
  async (updates, { getState, rejectWithValue }) => {
    try {
      const currentUser = getState().auth.user;
      const res = await authService.updateProfile(currentUser, updates);
      return res.user;
    } catch (err) {
      return rejectWithValue(err.message || 'Failed to update profile.');
    }
  }
);

const authSlice = createSlice({
  name: 'auth',
  initialState: {
    user: initialSession?.user || null,
    token: initialSession?.token || null,
    authMode: initialSession?.authMode || null,
    isAuthenticated: Boolean(initialSession?.user),
    loading: false,
    hydrating: false,
    error: null,
    notifications: initialAccountData?.notifications || [],
  },
  reducers: {
    clearAuthError(state) {
      state.error = null;
    },
    addNotification(state, action) {
      const next = {
        id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        read: false,
        time: new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }),
        ...action.payload,
      };
      state.notifications.unshift(next);
      if (state.notifications.length > 25) {
        state.notifications.pop();
      }
      if (isMockMode() && state.user?.id) {
        saveUserAccountData(state.user.id, { notifications: state.notifications });
      }
    },
    markAllNotificationsRead(state) {
      state.notifications.forEach((n) => {
        n.read = true;
      });
      if (isMockMode() && state.user?.id) {
        saveUserAccountData(state.user.id, { notifications: state.notifications });
      }
    },
    forceLogout(state) {
      state.user = null;
      state.token = null;
      state.authMode = null;
      state.isAuthenticated = false;
      state.notifications = [];
      state.error = null;
      clearSessionStorage();
    },
  },
  extraReducers: (builder) => {
    const handleAuthSuccess = (state, action) => {
      state.loading = false;
      state.error = null;
      state.user = action.payload.session.user;
      state.token = action.payload.session.token;
      state.authMode = action.payload.session.authMode;
      state.isAuthenticated = true;
      state.notifications = action.payload.accountData?.notifications || [];
    };

    builder
      .addCase(loginUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loginUser.fulfilled, handleAuthSuccess)
      .addCase(loginUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || action.error.message;
      })
      .addCase(registerUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(registerUser.fulfilled, handleAuthSuccess)
      .addCase(registerUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || action.error.message;
      })
      .addCase(loginQuickDemo.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loginQuickDemo.fulfilled, handleAuthSuccess)
      .addCase(loginQuickDemo.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || action.error.message;
      })
      .addCase(hydrateAccountFromBackend.pending, (state) => {
        state.hydrating = true;
      })
      .addCase(hydrateAccountFromBackend.fulfilled, (state) => {
        state.hydrating = false;
      })
      .addCase(hydrateAccountFromBackend.rejected, (state, action) => {
        state.hydrating = false;
        state.error = action.payload || action.error.message;
      })
      .addCase(logoutUserThunk.fulfilled, (state) => {
        state.user = null;
        state.token = null;
        state.authMode = null;
        state.isAuthenticated = false;
        state.notifications = [];
        state.error = null;
      })
      .addCase(updateUserProfile.pending, (state) => {
        state.loading = true;
      })
      .addCase(updateUserProfile.fulfilled, (state, action) => {
        state.loading = false;
        state.user = action.payload;
      })
      .addCase(updateUserProfile.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || action.error.message;
      });
  },
});

export const {
  clearAuthError,
  addNotification,
  markAllNotificationsRead,
  forceLogout,
} = authSlice.actions;

export default authSlice.reducer;
