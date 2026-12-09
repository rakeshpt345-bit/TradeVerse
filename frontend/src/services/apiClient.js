import axios from 'axios';

export const API_BASE_URL =
  import.meta.env?.VITE_API_URL || 'http://localhost:5000/api';

export const USE_MOCK_DATA =
  import.meta.env?.VITE_USE_MOCK_DATA !== 'false';

/**
 * Runtime check so tests can verify both standalone demo mode and backend mode
 * without mutating Vite build-time env constants.
 */
export function isMockMode() {
  if (typeof globalThis.__TRADEVERSE_MOCK_MODE__ === 'boolean') {
    return globalThis.__TRADEVERSE_MOCK_MODE__;
  }
  return USE_MOCK_DATA;
}

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use(
  (config) => {
    const token =
      typeof localStorage !== 'undefined'
        ? localStorage.getItem('tradeverse_token')
        : null;
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const data = error?.response?.data;
    const message =
      data?.message ||
      error?.message ||
      'Unable to reach TradeVerse server';
    const enrichedError = new Error(message);
    enrichedError.status = error?.response?.status;
    enrichedError.data = data;
    return Promise.reject(enrichedError);
  }
);

export default apiClient;
