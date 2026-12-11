import { getEnv } from '../../config/environment.js';
import { normalizeCandle, validateCandleSeries } from '../ingestion/dataValidator.js';

/**
 * Deterministic PRNG + Historical OHLC Candle Engine.
 * Produces chronologically strictly-increasing valid OHLCV bars with zero duplicates.
 * Supports 1m, 5m, 15m, 30m, 1h, 1D, 1W, 1M, 3M, 6M, 1Y, and 5Y.
 */

export const SUPPORTED_OHLC_TIMEFRAMES = [
  '1m',
  '5m',
  '15m',
  '30m',
  '1h',
  '1D',
  '1W',
  '1M',
  '3M',
  '6M',
  '1Y',
  '5Y',
];

export const TIMEFRAME_CONFIG = {
  '1m': { points: 48, stepSec: 60, volatility: 0.0035 },
  '5m': { points: 54, stepSec: 300, volatility: 0.0045 },
  '15m': { points: 56, stepSec: 900, volatility: 0.0055 },
  '30m': { points: 56, stepSec: 1800, volatility: 0.0065 },
  '1h': { points: 60, stepSec: 3600, volatility: 0.0075 },
  '1D': { points: 72, stepSec: 300, volatility: 0.0045 },
  '1W': { points: 56, stepSec: 3600, volatility: 0.008 },
  '1M': { points: 30, stepSec: 86400, volatility: 0.012 },
  '3M': { points: 90, stepSec: 86400, volatility: 0.016 },
  '6M': { points: 90, stepSec: 86400 * 2, volatility: 0.018 },
  '1Y': { points: 120, stepSec: 86400 * 3, volatility: 0.022 },
  '5Y': { points: 130, stepSec: 86400 * 14, volatility: 0.032 },
};

export function hashSeedString(input) {
  let h = 2166136261;
  const str = String(input || 'tradeverse-demo');
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0 || 1;
}

export function createSeededRng(seedInput) {
  let state = hashSeedString(seedInput);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateDeterministicOhlcCandles({
  symbol,
  timeframe = '1D',
  anchorPrice = 1548.75,
  anchorTimeMs = null,
  pointCount = null,
  seedPrefix = null,
} = {}) {
  const tf = TIMEFRAME_CONFIG[timeframe] || TIMEFRAME_CONFIG['1D'];
  const count = pointCount || tf.points;
  const { stepSec, volatility } = tf;
  const envSeed = seedPrefix || getEnv().SIMULATION_SEED || 'tradeverse-demo';
  const nextRand = createSeededRng(`${envSeed}:${String(symbol).toUpperCase()}:${timeframe}`);

  const baseSec = Math.floor((anchorTimeMs || Date.now()) / 1000);
  const endSec = baseSec - (baseSec % stepSec);

  const safeAnchor = Math.max(10, Number(anchorPrice) || 100);
  const raw = [];
  let cursor = safeAnchor * (0.94 + nextRand() * 0.04);

  for (let i = 0; i < count; i += 1) {
    const time = endSec - (count - 1 - i) * stepSec;
    const drift = (safeAnchor - cursor) / Math.max(4, count - i);
    const shock = (nextRand() - 0.485) * safeAnchor * volatility;
    const open = cursor;
    let close = Math.max(1, open + drift + shock);
    if (i === count - 1) close = safeAnchor;

    const wickUp = Math.abs(nextRand()) * safeAnchor * volatility * 0.65;
    const wickDown = Math.abs(nextRand()) * safeAnchor * volatility * 0.65;
    const high = Math.max(open, close) + wickUp;
    const low = Math.max(0.5, Math.min(open, close) - wickDown);
    const volume = Math.round(140000 + nextRand() * 680000);

    raw.push(normalizeCandle({ time, open, high, low, close, volume }));
    cursor = close;
  }

  validateCandleSeries(raw);
  return raw;
}
