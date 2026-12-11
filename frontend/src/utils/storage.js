import { INITIAL_VIRTUAL_BALANCE } from './constants.js';

const SESSION_KEY = 'tradeverse_session';
const ACCOUNTS_KEY = 'tradeverse_demo_accounts';
const TOKEN_KEY = 'tradeverse_token';
const ACCOUNT_DATA_PREFIX = 'tradeverse_account_data_';

function safeParse(raw, fallback) {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function getDefaultAccountData(userId) {
  return {
    userId,
    wallet: {
      initialBalance: INITIAL_VIRTUAL_BALANCE,
      availableBalance: INITIAL_VIRTUAL_BALANCE,
      reservedBalance: 0,
      realizedPnL: 0,
      currency: 'INR',
      capitalGranted: true,
    },
    holdings: [],
    orders: [],
    transactions: [],
    watchlist: [],
    completedLessons: [],
    chartAnnotations: {},
    notifications: [
      {
        id: `notif-welcome-${Date.now()}`,
        title: 'Virtual Wallet Initialized',
        message: '₹10,00,000 in virtual paper trading capital has been credited.',
        time: new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }),
        read: false,
        type: 'info',
      },
    ],
  };
}

export function loadSavedSession() {
  if (typeof localStorage === 'undefined') return null;
  const session = safeParse(localStorage.getItem(SESSION_KEY), null);
  if (!session || !session.user || !session.user.id || !session.user.email) {
    return null;
  }
  return session;
}

export function saveSession(session) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    if (session?.token) {
      localStorage.setItem(TOKEN_KEY, session.token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // Ignore quota errors
  }
}

export function clearSessionStorage() {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Stores non-sensitive demo account metadata (never passwords!)
 */
export function loadDemoAccounts() {
  if (typeof localStorage === 'undefined') return [];
  const list = safeParse(localStorage.getItem(ACCOUNTS_KEY), []);
  return Array.isArray(list) ? list : [];
}

export function saveDemoAccount(user) {
  if (typeof localStorage === 'undefined' || !user?.email) return;
  const accounts = loadDemoAccounts();
  const normalizedEmail = user.email.trim().toLowerCase();
  const sanitizedUser = {
    id: user.id,
    name: user.name,
    initials: user.initials,
    email: normalizedEmail,
    experienceLevel: user.experienceLevel || 'Beginner Learner',
    joinedDate: user.joinedDate || new Date().toISOString().slice(0, 10),
    preferredExchange: user.preferredExchange || 'NSE',
    defaultOrderType: user.defaultOrderType || 'MARKET',
    notificationsEnabled: user.notificationsEnabled !== false,
  };
  const idx = accounts.findIndex((a) => a.email === normalizedEmail);
  if (idx >= 0) {
    accounts[idx] = { ...accounts[idx], ...sanitizedUser };
  } else {
    accounts.push(sanitizedUser);
  }
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore quota errors
  }
}

export function findDemoAccountByEmail(email) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  return loadDemoAccounts().find((a) => a.email === normalizedEmail) || null;
}

export function loadUserAccountData(userId) {
  if (!userId || typeof localStorage === 'undefined') {
    return getDefaultAccountData(userId || 'anon');
  }
  const saved = safeParse(localStorage.getItem(`${ACCOUNT_DATA_PREFIX}${userId}`), null);
  if (!saved || typeof saved !== 'object') {
    const fresh = getDefaultAccountData(userId);
    saveUserAccountData(userId, fresh);
    return fresh;
  }
  const fallback = getDefaultAccountData(userId);
  return {
    ...fallback,
    ...saved,
    wallet: {
      ...fallback.wallet,
      ...(saved.wallet || {}),
    },
    holdings: Array.isArray(saved.holdings) ? saved.holdings : [],
    orders: Array.isArray(saved.orders) ? saved.orders : [],
    transactions: Array.isArray(saved.transactions) ? saved.transactions : [],
    watchlist: Array.isArray(saved.watchlist) ? saved.watchlist : [],
    completedLessons: Array.isArray(saved.completedLessons) ? saved.completedLessons : [],
    chartAnnotations:
      saved.chartAnnotations && typeof saved.chartAnnotations === 'object'
        ? saved.chartAnnotations
        : {},
    notifications: Array.isArray(saved.notifications)
      ? saved.notifications
      : fallback.notifications,
  };
}

export function saveUserAccountData(userId, partialData) {
  if (!userId || typeof localStorage === 'undefined') return;
  const existing = safeParse(localStorage.getItem(`${ACCOUNT_DATA_PREFIX}${userId}`), null) ||
    getDefaultAccountData(userId);
  const next = {
    ...existing,
    ...partialData,
  };
  try {
    localStorage.setItem(`${ACCOUNT_DATA_PREFIX}${userId}`, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
}
