import { getEnv } from '../../config/environment.js';
import { getMarketDataProvider, MAX_CLOCK_SKEW_MS } from '../../services/marketData.service.js';
import { ApiError } from '../../utils/ApiError.js';
import {
  buildExpirySchedule,
  generateSyntheticOptionsChain,
  normalizeOptionUnderlying,
  OPTIONS_UNDERLYING_CONFIG,
  SUPPORTED_OPTION_UNDERLYINGS,
} from './optionSimulator.js';

/**
 * Canonical Single-Source Option Quote Service.
 * Option chain, individual contract lookup, market/limit/stop-loss/target execution,
 * position valuation, and real-time updates all consume this exact quote pipeline.
 */

let quoteTimestampOverrideMs = null;

export function setOptionQuoteTimestampOverride(msOrNull) {
  quoteTimestampOverrideMs = msOrNull;
}

export function parseContractSymbol(contractSymbol) {
  const clean = String(contractSymbol || '').trim().toUpperCase();
  const match = clean.match(/^(NIFTY50|BANKNIFTY|SENSEX)-(\d{4})(\d{2})(\d{2})-(\d+(?:\.\d+)?)-(CE|PE)$/);
  if (!match) return null;
  const [, underlying, yyyy, mm, dd, strikeStr, optionType] = match;
  return {
    underlying,
    expiryDate: `${yyyy}-${mm}-${dd}`,
    strikePrice: Number(strikeStr),
    optionType,
    contractSymbol: clean,
  };
}

export function assertFreshOptionQuote(quote) {
  if (!quote) {
    throw new ApiError(404, 'Option contract quote not found.', 'OPTION_QUOTE_NOT_FOUND');
  }
  if (!Number.isFinite(quote.bid) || quote.bid <= 0 || !Number.isFinite(quote.ask) || quote.ask <= 0) {
    throw new ApiError(
      422,
      `Invalid synthetic bid/ask price for ${quote.contractSymbol}.`,
      'INVALID_OPTION_PRICE'
    );
  }
  if (quote.bid > quote.ask) {
    throw new ApiError(
      422,
      `Crossed option quote (bid > ask) for ${quote.contractSymbol}.`,
      'INVALID_OPTION_SPREAD'
    );
  }
  if (!quote.timestamp) {
    throw new ApiError(
      422,
      `Option quote timestamp is missing for ${quote.contractSymbol}.`,
      'MISSING_MARKET_TIMESTAMP'
    );
  }

  const parsedMs = Date.parse(quote.timestamp);
  if (!Number.isFinite(parsedMs)) {
    throw new ApiError(
      422,
      `Option quote timestamp is invalid for ${quote.contractSymbol}.`,
      'INVALID_MARKET_TIMESTAMP'
    );
  }

  const ageMs = Date.now() - parsedMs;
  if (ageMs < -MAX_CLOCK_SKEW_MS) {
    throw new ApiError(
      422,
      `Option quote timestamp for ${quote.contractSymbol} is in the future.`,
      'FUTURE_MARKET_TIMESTAMP'
    );
  }

  const maxAgeMs = getEnv().MARKET_DATA_STALE_AFTER_MS;
  if (ageMs > maxAgeMs) {
    throw new ApiError(
      422,
      `Option quote for ${quote.contractSymbol} is stale (${Math.round(
        ageMs / 1000
      )}s old). Execution blocked for safety.`,
      'STALE_MARKET_DATA'
    );
  }
}

export async function getCanonicalUnderlyings() {
  const provider = getMarketDataProvider();
  const indicesList = await provider.getIndices();

  return SUPPORTED_OPTION_UNDERLYINGS.map((key) => {
    const cfg = OPTIONS_UNDERLYING_CONFIG[key];
    const liveIdx = indicesList.find((idx) => idx.id === key);
    return {
      underlying: cfg.underlying,
      displayName: cfg.displayName,
      exchange: cfg.exchange,
      lotSize: cfg.lotSize,
      strikeStep: cfg.strikeStep,
      expiryOffsetsDays: [...cfg.expiryOffsetsDays],
      spotPrice: Number(liveIdx?.value ?? cfg.defaultSpot),
      change: Number(liveIdx?.change ?? 0),
      changePercent: Number(liveIdx?.changePercent ?? 0),
      source: 'SIMULATED',
      sourceType: 'SYNTHETIC_MODEL',
      simulationLabel: 'SYNTHETIC OPTIONS DATA',
      timestamp: liveIdx?.lastUpdated || new Date().toISOString(),
    };
  });
}

export function getCanonicalExpiries(underlying = 'NIFTY50', referenceTimeMs = Date.now()) {
  const normalized = normalizeOptionUnderlying(underlying);
  if (!normalized) {
    throw new ApiError(
      400,
      `Unsupported options underlying "${underlying}".`,
      'INVALID_UNDERLYING'
    );
  }
  return buildExpirySchedule(normalized, referenceTimeMs);
}

export async function getCanonicalOptionChain({
  underlying = 'NIFTY50',
  expiryDate = null,
  spotPriceOverride = null,
  referenceTimeMs = null,
  extraStrikes = [],
} = {}) {
  const normalized = normalizeOptionUnderlying(underlying);
  if (!normalized) {
    throw new ApiError(
      400,
      `Options are available for NIFTY50, BANKNIFTY, and SENSEX only (received "${underlying}").`,
      'INVALID_UNDERLYING'
    );
  }

  const provider = getMarketDataProvider();
  const indicesList = await provider.getIndices();
  const quoteTs =
    quoteTimestampOverrideMs !== null
      ? new Date(quoteTimestampOverrideMs).toISOString()
      : new Date().toISOString();

  return generateSyntheticOptionsChain({
    underlying: normalized,
    expiryDate,
    spotPriceOverride,
    referenceTimeMs,
    quoteTimestampIso: quoteTs,
    indicesList,
    extraStrikes,
  });
}

export async function getCanonicalOptionQuote({
  contractSymbol = null,
  underlying = null,
  expiryDate = null,
  strikePrice = null,
  optionType = null,
  spotPriceOverride = null,
  referenceTimeMs = null,
  allowOutOfLadderStrike = true,
} = {}) {
  let targetUnderlying = underlying;
  let targetExpiry = expiryDate;
  let targetStrike = strikePrice !== null && strikePrice !== undefined ? Number(strikePrice) : null;
  let targetType = optionType;

  if (contractSymbol && (!targetUnderlying || !targetExpiry || !targetStrike || !targetType)) {
    const parsed = parseContractSymbol(contractSymbol);
    if (!parsed) {
      throw new ApiError(400, `Invalid contract symbol "${contractSymbol}".`, 'INVALID_CONTRACT');
    }
    targetUnderlying = parsed.underlying;
    targetExpiry = parsed.expiryDate;
    targetStrike = parsed.strikePrice;
    targetType = parsed.optionType;
  }

  const normalized = normalizeOptionUnderlying(targetUnderlying);
  if (!normalized) {
    throw new ApiError(400, `Unsupported options underlying "${targetUnderlying}".`, 'INVALID_UNDERLYING');
  }

  const cleanType = String(targetType || '').trim().toUpperCase();
  if (cleanType !== 'CE' && cleanType !== 'PE') {
    throw new ApiError(400, 'Option type must be CE or PE.', 'INVALID_OPTION_TYPE');
  }

  const chain = await getCanonicalOptionChain({
    underlying: normalized,
    expiryDate: targetExpiry,
    spotPriceOverride,
    referenceTimeMs,
    extraStrikes: allowOutOfLadderStrike && targetStrike ? [targetStrike] : [],
  });

  if (targetExpiry && chain.selectedExpiry !== targetExpiry) {
    throw new ApiError(
      422,
      `Expiry "${targetExpiry}" is invalid or unavailable for ${normalized}.`,
      'INVALID_OPTION_EXPIRY'
    );
  }

  const row = chain.rows.find((r) => r.strikePrice === targetStrike);
  if (!row) {
    throw new ApiError(
      422,
      `Strike price ${targetStrike} is unavailable for ${normalized} (${chain.selectedExpiry}).`,
      'INVALID_OPTION_STRIKE'
    );
  }

  const quote = cleanType === 'CE' ? row.ce : row.pe;
  return { chain, quote };
}
