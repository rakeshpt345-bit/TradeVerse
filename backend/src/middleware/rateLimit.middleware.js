import rateLimit from 'express-rate-limit';
import { logger } from '../utils/logger.js';

function createRateLimitHandler(scope, windowMs) {
  const defaultRetrySeconds = Math.max(1, Math.ceil(windowMs / 1000));
  return function handleRateLimit(req, res) {
    const retryAfterHeader = res.getHeader('Retry-After');
    const retryAfterSeconds = Number(retryAfterHeader) || defaultRetrySeconds;
    const safePath = `${req.baseUrl || ''}${req.path || ''}` || '/';

    logger.warn('HTTP rate limit exceeded', {
      scope,
      method: req.method,
      path: safePath,
      ip: req.ip,
      retryAfterSeconds,
    });

    if (!res.getHeader('Retry-After')) {
      res.setHeader('Retry-After', String(retryAfterSeconds));
    }

    return res.status(429).json({
      success: false,
      message:
        scope === 'AUTH'
          ? 'Too many authentication attempts. Please wait before trying again.'
          : 'Too many requests. Please slow down and try again shortly.',
      code: 'RATE_LIMITED',
      scope,
      retryAfterSeconds,
    });
  };
}

/**
 * Strict brute-force protection on authentication endpoints (login/register).
 */
export function createAuthRateLimiter(maxRequests = 25) {
  const windowMs = 15 * 60 * 1000;
  return rateLimit({
    windowMs,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    handler: createRateLimitHandler('AUTH', windowMs),
  });
}

/**
 * High-throughput limiter for safe read-only market data endpoints
 * (stock/index quotes, OHLC candles, rolling feed, synthetic options chain).
 */
export function createMarketReadRateLimiter(maxRequests = 1200) {
  const windowMs = 60 * 1000;
  return rateLimit({
    windowMs,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.method !== 'GET',
    handler: createRateLimitHandler('MARKET_READ', windowMs),
  });
}

/**
 * Dedicated limiter for financial mutations and simulation control writes
 * (orders, option orders, wallet resets, replay trading/control writes).
 */
export function createTradeWriteRateLimiter(maxRequests = 120) {
  const windowMs = 60 * 1000;
  return rateLimit({
    windowMs,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.method === 'GET',
    handler: createRateLimitHandler('TRADE_WRITE', windowMs),
  });
}

/**
 * General API limiter for account, watchlist, portfolio, and annotation endpoints.
 * Skips auth login/register and market read GETs so dedicated limiters own their buckets cleanly.
 */
export function createApiRateLimiter(maxRequests = 300) {
  const windowMs = 60 * 1000;
  return rateLimit({
    windowMs,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => {
      const path = req.path || '';
      if (path === '/health' || path === '/auth/login' || path === '/auth/register') {
        return true;
      }
      if (
        req.method === 'GET' &&
        (path.startsWith('/market') ||
          path.startsWith('/rolling') ||
          path === '/options/underlyings' ||
          path === '/options/expiries' ||
          path === '/options/chain' ||
          path === '/options/quote')
      ) {
        return true;
      }
      return false;
    },
    handler: createRateLimitHandler('API', windowMs),
  });
}
