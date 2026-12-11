import { resolveIndexId, SYNTHETIC_INDICES } from '../sample-data/sampleIndexData.js';
import { SYNTHETIC_STOCK_UNIVERSE } from '../sample-data/instruments.js';
import { generateDeterministicOhlcCandles } from '../services/historicalCandleEngine.js';

export const REPLAY_PRESETS = [
  {
    id: 'RELIANCE-5M',
    title: 'Reliance Industries — Intraday Trend Sample',
    symbol: 'RELIANCE',
    exchange: 'NSE',
    instrumentKind: 'STOCK',
    timeframe: '5m',
    seed: 'replay-reliance-trend-v1',
  },
  {
    id: 'TCS-15M',
    title: 'TCS — Consolidation & Breakout Sample',
    symbol: 'TCS',
    exchange: 'NSE',
    instrumentKind: 'STOCK',
    timeframe: '15m',
    seed: 'replay-tcs-breakout-v1',
  },
  {
    id: 'NIFTY50-5M',
    title: 'NIFTY 50 — Index Session Replay',
    symbol: 'NIFTY50',
    exchange: 'NSE',
    instrumentKind: 'INDEX',
    timeframe: '5m',
    seed: 'replay-nifty50-session-v1',
  },
  {
    id: 'SENSEX-5M',
    title: 'SENSEX — BSE Session Replay',
    symbol: 'SENSEX',
    exchange: 'BSE',
    instrumentKind: 'INDEX',
    timeframe: '5m',
    seed: 'replay-sensex-session-v1',
  },
];

export function resolveReplayInstrument(symbol, exchange = 'NSE') {
  const sym = String(symbol || '').trim().toUpperCase();
  const resolvedIndex = resolveIndexId(sym);
  const idx = SYNTHETIC_INDICES.find((i) => i.id === resolvedIndex);
  if (idx) {
    return {
      symbol: idx.id,
      exchange: idx.exchange,
      instrumentKind: 'INDEX',
      name: idx.name,
      anchorPrice: idx.value,
    };
  }

  const stock = SYNTHETIC_STOCK_UNIVERSE.find((s) => s.symbol === sym);
  if (stock) {
    const cleanExchange = exchange === 'BSE' ? 'BSE' : 'NSE';
    const multiplier = cleanExchange === 'BSE' ? 1.0005 : 1;
    return {
      symbol: stock.symbol,
      exchange: cleanExchange,
      instrumentKind: 'STOCK',
      name: stock.companyName,
      anchorPrice: Number((stock.price * multiplier).toFixed(2)),
    };
  }
  return null;
}

/**
 * Generates full deterministic sample bars for a replay session.
 * IMPORTANT: Never pass the full array out of ReplaySessionService; always slice [0..currentIndex].
 */
export function generateFullReplayTape(sessionDoc) {
  return generateDeterministicOhlcCandles({
    symbol: `REPLAY:${sessionDoc.symbol}:${sessionDoc.exchange}`,
    timeframe: sessionDoc.timeframe || '5m',
    anchorPrice: sessionDoc.anchorPriceRupees,
    anchorTimeMs: sessionDoc.anchorTimeMs,
    pointCount: sessionDoc.totalCandles || 60,
    seedPrefix: sessionDoc.seed,
  });
}

export function sliceVisibleReplayCandles(fullTape, currentIndex) {
  const safeIndex = Math.max(0, Math.min(fullTape.length - 1, Number(currentIndex) || 0));
  return fullTape.slice(0, safeIndex + 1);
}
