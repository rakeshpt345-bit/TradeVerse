import apiClient, { isMockMode } from './apiClient.js';
import { loadUserAccountData, saveUserAccountData } from '../utils/storage.js';

function normalizeSymbol(symbol) {
  return String(symbol || '').trim().toUpperCase();
}

export const annotationService = {
  async getAnnotations(symbol, userId = 'anon') {
    const sym = normalizeSymbol(symbol);
    if (!sym) return { symbol: '', drawings: [], levels: [] };

    if (isMockMode()) {
      const account = loadUserAccountData(userId || 'anon');
      const saved = account.chartAnnotations?.[sym];
      return {
        symbol: sym,
        drawings: Array.isArray(saved?.drawings) ? saved.drawings : [],
        levels: Array.isArray(saved?.levels) ? saved.levels : [],
        updatedAt: saved?.updatedAt || null,
      };
    }

    return apiClient.get(`/annotations/${encodeURIComponent(sym)}`);
  },

  async saveAnnotations(symbol, { drawings = [], levels = [] }, userId = 'anon') {
    const sym = normalizeSymbol(symbol);
    if (!sym) return { symbol: '', drawings: [], levels: [] };

    if (isMockMode()) {
      const account = loadUserAccountData(userId || 'anon');
      const nextMap = {
        ...(account.chartAnnotations || {}),
        [sym]: {
          symbol: sym,
          drawings,
          levels,
          updatedAt: new Date().toISOString(),
        },
      };
      saveUserAccountData(userId || 'anon', { chartAnnotations: nextMap });
      return nextMap[sym];
    }

    return apiClient.put(`/annotations/${encodeURIComponent(sym)}`, {
      drawings,
      levels,
    });
  },

  async clearAnnotations(symbol, userId = 'anon') {
    const sym = normalizeSymbol(symbol);
    if (!sym) return { symbol: '', drawings: [], levels: [] };

    if (isMockMode()) {
      const account = loadUserAccountData(userId || 'anon');
      const nextMap = { ...(account.chartAnnotations || {}) };
      delete nextMap[sym];
      saveUserAccountData(userId || 'anon', { chartAnnotations: nextMap });
      return { symbol: sym, drawings: [], levels: [], updatedAt: new Date().toISOString() };
    }

    return apiClient.delete(`/annotations/${encodeURIComponent(sym)}`);
  },
};
