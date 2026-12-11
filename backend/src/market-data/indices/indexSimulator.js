import { createSeededRng } from '../services/historicalCandleEngine.js';

/**
 * Deterministic synthetic index evolution step (SENSEX, NIFTY 50, BANKNIFTY).
 */
export function stepSyntheticIndex(indexObj, { tickNumber = 0, seed = 'tradeverse-demo', deltaFactor = null } = {}) {
  const factor =
    typeof deltaFactor === 'number' && Number.isFinite(deltaFactor)
      ? deltaFactor
      : (() => {
          const rng = createSeededRng(`${seed}:index:${indexObj.id}:${tickNumber}`);
          const sample = (rng() + rng()) / 2 - 0.495;
          return Math.max(0.994, Math.min(1.006, 1 + sample * 0.0028));
        })();

  const nextVal = Number(Math.max(100, indexObj.value * factor).toFixed(2));
  const change = Number((nextVal - indexObj.prevClose).toFixed(2));
  const changePercent =
    indexObj.prevClose > 0 ? Number(((change / indexObj.prevClose) * 100).toFixed(2)) : 0;

  indexObj.value = nextVal;
  indexObj.change = change;
  indexObj.changePercent = changePercent;
  indexObj.high = Number(Math.max(indexObj.high, nextVal).toFixed(2));
  indexObj.low = Number(Math.min(indexObj.low, nextVal).toFixed(2));
  indexObj.sparkline = [...(indexObj.sparkline || []).slice(1), nextVal];

  return indexObj;
}
