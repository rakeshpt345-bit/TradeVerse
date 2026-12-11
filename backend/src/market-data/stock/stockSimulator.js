import { createSeededRng } from '../services/historicalCandleEngine.js';

/**
 * Deterministic bounded step model for synthetic stock price movement.
 */
export function computeDeterministicStockFactor({
  symbol,
  exchange = 'NSE',
  tickNumber = 0,
  seed = 'tradeverse-demo',
  maxStepFraction = 0.004,
}) {
  const rng = createSeededRng(`${seed}:stock:${symbol}:${exchange}:${tickNumber}`);
  const sample = (rng() + rng()) / 2 - 0.495; // smooth triangular step centered ~0
  return Math.max(0.985, Math.min(1.015, 1 + sample * (maxStepFraction * 2)));
}

export function computeNextSyntheticQuote({
  currentPricePaise,
  highPaise,
  lowPaise,
  factor,
  tickNumber = 0,
  symbol = '',
  seed = 'tradeverse-demo',
}) {
  const nextPricePaise = Math.max(100, Math.round(currentPricePaise * factor));
  const rng = createSeededRng(`${seed}:vol:${symbol}:${tickNumber}`);
  const addedVolume = Math.round(150 + rng() * 1100);
  return {
    currentPricePaise: nextPricePaise,
    highPaise: Math.max(highPaise, nextPricePaise),
    lowPaise: Math.min(lowPaise, nextPricePaise),
    addedVolume,
  };
}
