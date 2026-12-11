import axios from 'axios';

export const API_BASE_URL =
  import.meta.env?.VITE_API_URL || 'http://localhost:5000/api';

export const USE_MOCK_DATA =
  import.meta.env?.VITE_USE_MOCK_DATA !== 'false';

const MAX_SAFE_GET_RETRIES = 2;
const inFlightGetRequests = new Map();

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

function buildGetRequestKey(url, config = {}) {
  const params = config?.params;
  if (!params || typeof params !== 'object') {
    return `GET:${url}`;
  }
  const sortedKeys = Object.keys(params).sort();
  const serialized = sortedKeys
    .filter((k) => params[k] !== undefined && params[k] !== null)
    .map((k) => `${k}=${String(params[k])}`)
    .join('&');
  return serialized ? `GET:${url}?${serialized}` : `GET:${url}`;
}

/**
 * Only retry safe GET requests for transient server/network failures (502, 503, 504, timeouts).
 * Explicitly NEVER retries HTTP 429 so rate-limited endpoints are never amplified.
 */
function isRetryableSafeGetError(error) {
  const status = error?.response?.status ?? error?.status;
  if (status === 429) {
    return false;
  }
  if (status === 502 || status === 503 || status === 504) {
    return true;
  }
  if (!error?.response && error?.code !== 'ERR_CANCELED') {
    return true;
  }
  return false;
}

function getTransientBackoffMs(retryCount) {
  return Math.min(1500, 350 * 2 ** retryCount);
}

function extractRetryAfterSeconds(error) {
  const headerVal = error?.response?.headers?.['retry-after'];
  const bodyVal = error?.response?.data?.retryAfterSeconds;
  const parsed = Number(headerVal ?? bodyVal);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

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
  async (error) => {
    const config = error?.config;
    const method = String(config?.method || '').toLowerCase();

    // Controlled retry with backoff STRICTLY for safe read-only GET requests on transient 502/503/504/network errors
    if (
      config &&
      method === 'get' &&
      !config.__skipRetry &&
      (config.__retryCount || 0) < MAX_SAFE_GET_RETRIES &&
      isRetryableSafeGetError(error)
    ) {
      const nextRetryCount = (config.__retryCount || 0) + 1;
      const delayMs = getTransientBackoffMs(nextRetryCount - 1);
      config.__retryCount = nextRetryCount;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      return apiClient.request(config);
    }

    const status = error?.response?.status ?? error?.status;
    const data = error?.response?.data ?? error?.data;
    const code = data?.code || error?.code || (status === 429 ? 'RATE_LIMITED' : undefined);
    const message =
      data?.message ||
      error?.message ||
      'Unable to reach TradeVerse server';

    const enrichedError = new Error(message);
    enrichedError.status = status;
    enrichedError.code = code;
    enrichedError.data = data;
    enrichedError.endpoint = config?.url || null;
    enrichedError.rateLimitScope = data?.scope || null;
    enrichedError.retryAfterSeconds = extractRetryAfterSeconds(error);
    enrichedError.isRateLimited = status === 429 || code === 'RATE_LIMITED';
    enrichedError.isNotFound =
      status === 404 || code === 'INDEX_NOT_FOUND' || code === 'STOCK_NOT_FOUND';
    enrichedError.isNetworkError = !error?.response && status === undefined;
    return Promise.reject(enrichedError);
  }
);

// Deduplicate identical concurrent GET requests unless explicitly disabled
const rawGet = apiClient.get.bind(apiClient);
apiClient.get = function deduplicatedGet(url, config = {}) {
  if (config?.__skipDedupe) {
    return rawGet(url, config);
  }
  const requestKey = buildGetRequestKey(url, config);
  const existing = inFlightGetRequests.get(requestKey);
  if (existing) {
    return existing;
  }
  const promise = rawGet(url, config).finally(() => {
    inFlightGetRequests.delete(requestKey);
  });
  inFlightGetRequests.set(requestKey, promise);
  return promise;
};

export default apiClient;
