import apiClient, { isMockMode } from './apiClient.js';
import {
  clearSessionStorage,
  findDemoAccountByEmail,
  loadSavedSession,
  saveDemoAccount,
  saveSession,
} from '../utils/storage.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function computeInitials(name) {
  return String(name || 'T')
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function validateLoginInput({ email, password }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPassword = String(password || '');

  if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
    return 'Please enter a valid email address.';
  }
  if (!cleanPassword || cleanPassword.length < 6) {
    return 'Password must be at least 6 characters.';
  }
  return null;
}

export function validateRegisterInput({ name, email, password, confirmPassword }) {
  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPassword = String(password || '');

  if (cleanName.length < 2) {
    return 'Full name must be at least 2 characters.';
  }
  if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
    return 'Please enter a valid email address.';
  }
  if (cleanPassword.length < 6) {
    return 'Password must be at least 6 characters.';
  }
  if (confirmPassword !== undefined && cleanPassword !== String(confirmPassword)) {
    return 'Passwords do not match.';
  }
  return null;
}

export const authService = {
  /**
   * Authenticates a user.
   * - Backend mode (!isMockMode()): delegates to POST /auth/login and stores the returned JWT & user.
   * - Standalone demo mode (isMockMode()): educational simulation only; checks local profile existence
   *   and validates non-empty format, without storing or verifying passwords.
   */
  async login(credentials) {
    const validationError = validateLoginInput(credentials);
    if (validationError) {
      throw new Error(validationError);
    }

    if (isMockMode()) {
      const normalizedEmail = credentials.email.trim().toLowerCase();
      const existing = findDemoAccountByEmail(normalizedEmail);
      if (!existing) {
        throw new Error(
          'No local demo profile found for this email. Register an account or use Quick Demo Sign-In.'
        );
      }
      const session = {
        user: existing,
        token: null,
        authMode: 'DEMO_LOCAL',
      };
      saveSession(session);
      return session;
    }

    const res = await apiClient.post('/auth/login', {
      email: credentials.email.trim().toLowerCase(),
      password: credentials.password,
    });
    if (!res?.user || !res?.token) {
      throw new Error('Invalid authentication response from server.');
    }
    const session = {
      user: res.user,
      token: res.token,
      authMode: 'JWT_BACKEND',
    };
    saveSession(session);
    return session;
  },

  async register(payload) {
    const validationError = validateRegisterInput(payload);
    if (validationError) {
      throw new Error(validationError);
    }

    if (isMockMode()) {
      const normalizedEmail = payload.email.trim().toLowerCase();
      const existing = findDemoAccountByEmail(normalizedEmail);
      if (existing) {
        throw new Error(
          'A local demo profile with this email already exists. Please sign in instead.'
        );
      }

      const cleanName = payload.name.trim();
      const newUser = {
        id: `usr_${Date.now()}`,
        name: cleanName,
        initials: computeInitials(cleanName),
        email: normalizedEmail,
        experienceLevel: payload.experienceLevel || 'Beginner Learner',
        joinedDate: new Date().toISOString().slice(0, 10),
        preferredExchange: 'NSE',
        defaultOrderType: 'MARKET',
        notificationsEnabled: true,
      };

      saveDemoAccount(newUser);
      const session = {
        user: newUser,
        token: null,
        authMode: 'DEMO_LOCAL',
      };
      saveSession(session);
      return session;
    }

    const res = await apiClient.post('/auth/register', {
      name: payload.name.trim(),
      email: payload.email.trim().toLowerCase(),
      password: payload.password,
      experienceLevel: payload.experienceLevel || 'Beginner Learner',
    });
    if (!res?.user || !res?.token) {
      throw new Error('Invalid registration response from server.');
    }
    const session = {
      user: res.user,
      token: res.token,
      authMode: 'JWT_BACKEND',
    };
    saveSession(session);
    return session;
  },

  async loginQuickDemo() {
    if (!isMockMode()) {
      throw new Error('Quick Demo mode is disabled when connected to a live backend.');
    }
    const demoEmail = 'learner@tradeverse.demo';
    let demoUser = findDemoAccountByEmail(demoEmail);
    if (!demoUser) {
      demoUser = {
        id: 'usr_demo_learner',
        name: 'Aarav Learner',
        initials: 'AL',
        email: demoEmail,
        experienceLevel: 'Beginner Learner',
        joinedDate: new Date().toISOString().slice(0, 10),
        preferredExchange: 'NSE',
        defaultOrderType: 'MARKET',
        notificationsEnabled: true,
      };
      saveDemoAccount(demoUser);
    }
    const session = {
      user: demoUser,
      token: null,
      authMode: 'DEMO_LOCAL',
    };
    saveSession(session);
    return session;
  },

  async logout() {
    if (!isMockMode()) {
      try {
        await apiClient.post('/auth/logout');
      } catch {
        // Proceed with local session cleanup even if backend request fails
      }
    }
    clearSessionStorage();
  },

  restoreSession() {
    return loadSavedSession();
  },

  async updateProfile(currentUser, updates) {
    if (isMockMode()) {
      const nextName = String(updates.name ?? currentUser?.name ?? '').trim();
      const nextUser = {
        ...currentUser,
        ...updates,
        name: nextName,
        initials: computeInitials(nextName),
      };
      saveDemoAccount(nextUser);
      const currentSession = loadSavedSession();
      if (currentSession) {
        saveSession({ ...currentSession, user: nextUser });
      }
      return { user: nextUser };
    }
    const res = await apiClient.put('/auth/profile', updates);
    const updatedUser = res?.user || { ...currentUser, ...updates };
    const currentSession = loadSavedSession();
    if (currentSession) {
      saveSession({ ...currentSession, user: updatedUser });
    }
    return { user: updatedUser };
  },
};
