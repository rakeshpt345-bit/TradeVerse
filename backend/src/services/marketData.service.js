import { getEnv } from '../config/environment.js';
import { LicensedMarketDataProvider } from '../market-data/providers/LicensedMarketDataProvider.js';
import { SimulatorProvider } from '../market-data/providers/SimulatorProvider.js';
import Stock from '../models/Stock.js';
import { AuthorizedMarketProvider } from '../providers/marketData/AuthorizedMarketProvider.js';
import { ApiError } from '../utils/ApiError.js';

export const MAX_CLOCK_SKEW_MS = 5000;

let activeProvider = null;

export function isSimulatorMode(providerName) {
  const normalized = String(providerName || '').trim().toLowerCase();
  return normalized === 'simulated' || normalized === 'simulator';
}

export function getMarketDataProvider() {
  if (!activeProvider) {
    const env = getEnv();
    if (env.MARKET_DATA_PROVIDER === 'licensed') {
      activeProvider = new LicensedMarketDataProvider({
        MARKET_DATA_API_KEY: env.MARKET_DATA_API_KEY,
        EXCHANGE_DATA_ENABLED: env.EXCHANGE_DATA_ENABLED,
        EXCHANGE_DATA_LICENSE_STATUS: env.EXCHANGE_DATA_LICENSE_STATUS,
      });
    } else if (env.MARKET_DATA_PROVIDER === 'authorized') {
      activeProvider = new AuthorizedMarketProvider(env.MARKET_DATA_API_KEY);
    } else {
      activeProvider = new SimulatorProvider();
    }
  }
  return activeProvider;
}

export function resetMarketDataProvider() {
  activeProvider = null;
}

/**
 * Ensures a Stock document has valid positive integer pricing, an OPEN session,
 * a valid non-future timestamp within clock-skew tolerance, and fresh data
 * within MARKET_DATA_STALE_AFTER_MS before allowing order execution.
 */
export function assertFreshMarketQuote(stockDoc) {
  if (!stockDoc) {
    throw new ApiError(404, 'Stock listing not found.', 'STOCK_NOT_FOUND');
  }
  if (stockDoc.marketStatus !== 'OPEN') {
    throw new ApiError(
      422,
      `Market session for ${stockDoc.symbol} (${stockDoc.exchange}) is currently closed.`,
      'MARKET_CLOSED'
    );
  }
  if (!Number.isInteger(stockDoc.currentPricePaise) || stockDoc.currentPricePaise <= 0) {
    throw new ApiError(
      422,
      `Invalid market price for ${stockDoc.symbol} (${stockDoc.exchange}).`,
      'INVALID_MARKET_PRICE'
    );
  }

  if (
    stockDoc.lastUpdated === null ||
    stockDoc.lastUpdated === undefined ||
    stockDoc.lastUpdated === ''
  ) {
    throw new ApiError(
      422,
      `Market quote timestamp is missing for ${stockDoc.symbol} (${stockDoc.exchange}).`,
      'MISSING_MARKET_TIMESTAMP'
    );
  }

  const parsedDate =
    stockDoc.lastUpdated instanceof Date
      ? stockDoc.lastUpdated
      : new Date(stockDoc.lastUpdated);
  const quoteTimeMs = parsedDate.getTime();

  if (!Number.isFinite(quoteTimeMs)) {
    throw new ApiError(
      422,
      `Market quote timestamp is invalid for ${stockDoc.symbol} (${stockDoc.exchange}).`,
      'INVALID_MARKET_TIMESTAMP'
    );
  }

  const ageMs = Date.now() - quoteTimeMs;
  if (ageMs < -MAX_CLOCK_SKEW_MS) {
    throw new ApiError(
      422,
      `Market quote timestamp for ${stockDoc.symbol} (${stockDoc.exchange}) is in the future beyond clock-skew tolerance.`,
      'FUTURE_MARKET_TIMESTAMP'
    );
  }

  const maxAgeMs = getEnv().MARKET_DATA_STALE_AFTER_MS;
  if (ageMs > maxAgeMs) {
    throw new ApiError(
      422,
      `Market price for ${stockDoc.symbol} (${stockDoc.exchange}) is stale (${Math.round(
        ageMs / 1000
      )}s old). Execution blocked for safety.`,
      'STALE_MARKET_DATA'
    );
  }
}

export async function getAuthoritativeStockDoc(symbol, exchange, session = null) {
  const sym = String(symbol || '').trim().toUpperCase();
  const ex = String(exchange || 'NSE').trim().toUpperCase();
  const query = Stock.findOne({ symbol: sym, exchange: ex });
  if (session) query.session(session);
  const stockDoc = await query;
  if (!stockDoc) {
    throw new ApiError(404, `Stock ${sym} (${ex}) not found.`, 'STOCK_NOT_FOUND');
  }
  return stockDoc;
}
