import { getEnv } from '../../config/environment.js';
import {
  resolveIndexId,
  SYNTHETIC_INDICES,
} from '../sample-data/sampleIndexData.js';
import { createSeededRng } from '../services/historicalCandleEngine.js';
import marketClockService from '../services/marketClockService.js';
import { calculateOptionPriceAndGreeks } from './optionGreeks.js';

/**
 * Configurable Synthetic Options Metadata & Chain Generator for NIFTY50, BANKNIFTY & SENSEX.
 * Contract specs (lot size, strike step, expiry offsets) are kept strictly configurable.
 * Every option quote, bid/ask, OI, and Greek is model-generated (SYNTHETIC_MODEL).
 */

export const OPTIONS_UNDERLYING_CONFIG = {
  NIFTY50: {
    underlying: 'NIFTY50',
    displayName: 'NIFTY 50',
    exchange: 'NSE',
    lotSize: 75,
    strikeStep: 50,
    strikesEachSide: 8,
    baseIvOffset: 0.0,
    spreadBps: 40, // 0.40% half-spread configurable model
    expiryOffsetsDays: [7, 14, 28],
    defaultSpot: 25296.4,
  },
  BANKNIFTY: {
    underlying: 'BANKNIFTY',
    displayName: 'NIFTY BANK',
    exchange: 'NSE',
    lotSize: 30,
    strikeStep: 100,
    strikesEachSide: 8,
    baseIvOffset: 0.025,
    spreadBps: 45,
    expiryOffsetsDays: [7, 14, 28],
    defaultSpot: 53420.85,
  },
  SENSEX: {
    underlying: 'SENSEX',
    displayName: 'SENSEX',
    exchange: 'BSE',
    lotSize: 10,
    strikeStep: 100,
    strikesEachSide: 8,
    baseIvOffset: 0.005,
    spreadBps: 42,
    expiryOffsetsDays: [7, 14, 28],
    defaultSpot: 82640.17,
  },
};

export const SUPPORTED_OPTION_UNDERLYINGS = Object.keys(OPTIONS_UNDERLYING_CONFIG);

export function normalizeOptionUnderlying(raw) {
  const resolved = resolveIndexId(raw || 'NIFTY50');
  if (SUPPORTED_OPTION_UNDERLYINGS.includes(resolved)) {
    return resolved;
  }
  return null;
}

export function buildExpirySchedule(underlying, referenceMs = Date.now()) {
  const cfg = OPTIONS_UNDERLYING_CONFIG[underlying];
  if (!cfg) return [];

  return cfg.expiryOffsetsDays.map((daysOffset) => {
    const expiryMs = referenceMs + daysOffset * 24 * 60 * 60 * 1000;
    const expiryDate = new Date(expiryMs).toISOString().slice(0, 10);
    return {
      expiryDate,
      daysToExpiry: daysOffset,
      timeToExpiryYears: Number((daysOffset / 365).toFixed(6)),
    };
  });
}

export function computeExpiryTimeYears(expiryDateStr, referenceMs = Date.now()) {
  const expiryMs = Date.parse(`${expiryDateStr}T15:30:00+05:30`);
  if (!Number.isFinite(expiryMs)) {
    return 7 / 365;
  }
  const diffMs = Math.max(0, expiryMs - referenceMs);
  return diffMs / (365 * 24 * 60 * 60 * 1000);
}

export function computeSkewedVolatility(baseIv, spotPrice, strikePrice, timeToExpiryYears) {
  const logMoneyness = Math.log(strikePrice / Math.max(1, spotPrice));
  // Smooth deterministic quadratic volatility smile + mild downside put skew
  const skew = -0.18 * logMoneyness + 1.35 * logMoneyness * logMoneyness;
  const termAdjustment = timeToExpiryYears > 0.06 ? 0.008 : 0;
  return Number(Math.max(0.08, Math.min(0.85, baseIv + skew + termAdjustment)).toFixed(4));
}

export function buildContractSymbol(underlying, expiryDate, strikePrice, optionType) {
  const compactExpiry = String(expiryDate).replace(/-/g, '');
  return `${underlying}-${compactExpiry}-${strikePrice}-${optionType}`;
}

export function roundTickRupees(value) {
  const safe = Math.max(0.05, Number(value) || 0.05);
  return Number((Math.round(safe * 20) / 20).toFixed(2));
}

export function buildSyntheticOptionQuote({
  underlying,
  exchange = 'NSE',
  spotPrice,
  prevSpotPrice = null,
  strikePrice,
  expiryDate,
  optionType,
  timeToExpiryYears,
  baseIv,
  riskFreeRate,
  lotSize,
  spreadBps = 40,
  atmStrike,
  timestampIso = null,
}) {
  const iv = computeSkewedVolatility(baseIv, spotPrice, strikePrice, timeToExpiryYears);
  const { price, intrinsicValue, timeValue, greeks } = calculateOptionPriceAndGreeks({
    spotPrice,
    strikePrice,
    timeToExpiryYears,
    riskFreeRate,
    volatility: iv,
    optionType,
  });

  const prevSpot = Number(prevSpotPrice || spotPrice);
  const prevRef = calculateOptionPriceAndGreeks({
    spotPrice: prevSpot,
    strikePrice,
    timeToExpiryYears,
    riskFreeRate,
    volatility: computeSkewedVolatility(baseIv, prevSpot, strikePrice, timeToExpiryYears),
    optionType,
  });

  const ltp = roundTickRupees(price);
  const prevLtp = roundTickRupees(prevRef.price);
  const change = Number((ltp - prevLtp).toFixed(2));
  const changePercent =
    prevLtp > 0 ? Number(((change / prevLtp) * 100).toFixed(2)) : 0;

  const spreadRate = Math.max(0.001, spreadBps / 10000);
  const halfSpread = Math.max(0.05, Number((ltp * spreadRate).toFixed(2)));
  const rawBid = roundTickRupees(Math.max(0.05, ltp - halfSpread));
  const ask = roundTickRupees(Math.max(ltp + halfSpread, rawBid + 0.05));
  const bid = Math.min(rawBid, ask);

  const moneynessDistance = Math.abs(strikePrice - atmStrike) / Math.max(1, spotPrice);
  const proximityWeight = Math.exp(-moneynessDistance * 28);
  const rng = createSeededRng(`${underlying}:${expiryDate}:${strikePrice}:${optionType}`);
  const openInterest = Math.round(12000 + proximityWeight * 185000 * (0.7 + rng() * 0.6));
  const volume = Math.round(openInterest * (0.25 + rng() * 0.55));

  const isITM =
    optionType === 'CE' ? spotPrice > strikePrice : spotPrice < strikePrice;
  const isATM = strikePrice === atmStrike;
  const moneyness = isATM ? 'ATM' : isITM ? 'ITM' : 'OTM';

  return {
    contractSymbol: buildContractSymbol(underlying, expiryDate, strikePrice, optionType),
    underlying,
    exchange,
    expiryDate,
    strikePrice,
    optionType,
    lotSize,
    ltp,
    bid,
    ask,
    change,
    changePercent,
    intrinsicValue: Number(intrinsicValue.toFixed(2)),
    timeValue: Number(timeValue.toFixed(2)),
    iv: Number((iv * 100).toFixed(2)),
    ivDecimal: iv,
    openInterest,
    volume,
    delta: greeks.delta,
    gamma: greeks.gamma,
    theta: greeks.theta,
    vega: greeks.vega,
    moneyness,
    isATM,
    isITM,
    timestamp: timestampIso || new Date().toISOString(),
    source: 'SIMULATED',
    sourceType: 'SYNTHETIC_MODEL',
    dataMode: 'SIMULATED',
    simulationLabel: 'SYNTHETIC OPTIONS DATA',
  };
}

export function generateSyntheticOptionsChain({
  underlying = 'NIFTY50',
  expiryDate = null,
  spotPriceOverride = null,
  referenceTimeMs = null,
  quoteTimestampIso = null,
  indicesList = null,
  extraStrikes = [],
} = {}) {
  const normalized = normalizeOptionUnderlying(underlying);
  if (!normalized) {
    throw new Error(
      `Unsupported options underlying "${underlying}". Use NIFTY50, BANKNIFTY, or SENSEX.`
    );
  }

  const cfg = OPTIONS_UNDERLYING_CONFIG[normalized];
  const env = getEnv();
  const clock = marketClockService.getClockState();
  const refMs = referenceTimeMs || clock.simulationTimestampMs || Date.now();
  const tsIso = quoteTimestampIso || clock.lastTickAt || new Date().toISOString();
  const riskFreeRate = env.OPTIONS_RISK_FREE_RATE ?? 0.065;
  const baseIv = (env.OPTIONS_DEFAULT_IV ?? 0.16) + cfg.baseIvOffset;

  const indexPool = indicesList || SYNTHETIC_INDICES;
  const idxObj = indexPool.find((i) => i.id === normalized);
  const spotPrice = Number(spotPriceOverride || idxObj?.value || cfg.defaultSpot);
  const prevSpotPrice = Number(idxObj?.prevClose || spotPrice);

  const expiries = buildExpirySchedule(normalized, refMs);
  const selectedExpiryObj =
    expiries.find((e) => e.expiryDate === expiryDate) || expiries[0];

  const tYears = selectedExpiryObj.timeToExpiryYears;

  const atmStrike = Math.round(spotPrice / cfg.strikeStep) * cfg.strikeStep;
  const strikeSet = new Set();
  for (let i = -cfg.strikesEachSide; i <= cfg.strikesEachSide; i += 1) {
    const candidate = atmStrike + i * cfg.strikeStep;
    if (candidate > 0) strikeSet.add(candidate);
  }
  for (const s of extraStrikes) {
    const num = Number(s);
    if (Number.isFinite(num) && num > 0) strikeSet.add(num);
  }
  const strikes = [...strikeSet].sort((a, b) => a - b);

  const rows = strikes.map((strikePrice) => {
    const ce = buildSyntheticOptionQuote({
      underlying: normalized,
      exchange: cfg.exchange,
      spotPrice,
      prevSpotPrice,
      strikePrice,
      expiryDate: selectedExpiryObj.expiryDate,
      optionType: 'CE',
      timeToExpiryYears: tYears,
      baseIv,
      riskFreeRate,
      lotSize: cfg.lotSize,
      spreadBps: cfg.spreadBps,
      atmStrike,
      timestampIso: tsIso,
    });
    const pe = buildSyntheticOptionQuote({
      underlying: normalized,
      exchange: cfg.exchange,
      spotPrice,
      prevSpotPrice,
      strikePrice,
      expiryDate: selectedExpiryObj.expiryDate,
      optionType: 'PE',
      timeToExpiryYears: tYears,
      baseIv,
      riskFreeRate,
      lotSize: cfg.lotSize,
      spreadBps: cfg.spreadBps,
      atmStrike,
      timestampIso: tsIso,
    });
    return {
      strikePrice,
      isATM: strikePrice === atmStrike,
      ce,
      pe,
    };
  });

  return {
    underlying: normalized,
    displayName: cfg.displayName,
    exchange: cfg.exchange,
    spotPrice: Number(spotPrice.toFixed(2)),
    atmStrike,
    lotSize: cfg.lotSize,
    strikeStep: cfg.strikeStep,
    riskFreeRate,
    selectedExpiry: selectedExpiryObj.expiryDate,
    daysToExpiry: Math.max(0, Math.round(tYears * 365)),
    expiries: expiries.map((e) => e.expiryDate),
    strikes,
    rows,
    source: 'SIMULATED',
    sourceType: 'SYNTHETIC_MODEL',
    dataMode: 'SIMULATED',
    simulationLabel: 'SYNTHETIC OPTIONS DATA — EDUCATIONAL SIMULATION ONLY',
    disclaimer:
      'All option premiums, bid/ask spreads, open interest, implied volatility, and Greeks are mathematically generated via Black-Scholes for educational paper trading only.',
    timestamp: tsIso,
  };
}
