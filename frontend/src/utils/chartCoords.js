export function interpolateTimeToX(timeSec, candles, timeScale) {
  if (!timeScale || typeof timeSec !== 'number' || !Number.isFinite(timeSec)) return null;

  const direct = timeScale.timeToCoordinate(timeSec);
  if (typeof direct === 'number' && Number.isFinite(direct)) {
    return direct;
  }

  if (!Array.isArray(candles) || candles.length === 0) return null;
  if (candles.length === 1) {
    return timeScale.logicalToCoordinate(0);
  }

  const first = candles[0].time;
  const lastIdx = candles.length - 1;
  const last = candles[lastIdx].time;
  const defaultStep = Math.max(60, (last - first) / lastIdx);

  let logicalIdx;
  if (timeSec <= first) {
    const step = Math.max(1, candles[1].time - first || defaultStep);
    logicalIdx = (timeSec - first) / step;
  } else if (timeSec >= last) {
    const step = Math.max(1, last - candles[lastIdx - 1].time || defaultStep);
    logicalIdx = lastIdx + (timeSec - last) / step;
  } else {
    let low = 0;
    let high = lastIdx - 1;
    logicalIdx = 0;
    while (low <= high) {
      const mid = (low + high) >> 1;
      const t0 = candles[mid].time;
      const t1 = candles[mid + 1].time;
      if (timeSec >= t0 && timeSec <= t1) {
        const span = Math.max(1, t1 - t0);
        logicalIdx = mid + (timeSec - t0) / span;
        break;
      }
      if (timeSec < t0) {
        high = mid - 1;
      } else {
        low = mid + 1;
      }
    }
  }

  const coord = timeScale.logicalToCoordinate(logicalIdx);
  return typeof coord === 'number' && Number.isFinite(coord) ? coord : null;
}

export function coordinateXToTime(x, candles, timeScale) {
  if (!timeScale || !Array.isArray(candles) || candles.length === 0) return null;
  const direct = timeScale.coordinateToTime(x);
  if (typeof direct === 'number' && Number.isFinite(direct)) {
    return direct;
  }

  const logical = timeScale.coordinateToLogical(x);
  if (typeof logical !== 'number' || !Number.isFinite(logical)) {
    return candles[candles.length - 1].time;
  }

  if (candles.length === 1) return candles[0].time;
  const lastIdx = candles.length - 1;
  const avgStep = Math.max(60, (candles[lastIdx].time - candles[0].time) / lastIdx);

  if (logical <= 0) {
    return Math.round(candles[0].time + logical * avgStep);
  }
  if (logical >= lastIdx) {
    return Math.round(candles[lastIdx].time + (logical - lastIdx) * avgStep);
  }

  const baseIdx = Math.floor(logical);
  const frac = logical - baseIdx;
  const t0 = candles[baseIdx].time;
  const t1 = candles[Math.min(lastIdx, baseIdx + 1)].time;
  return Math.round(t0 + frac * (t1 - t0));
}

export function formatChartDate(unixSec) {
  if (typeof unixSec !== 'number' || !Number.isFinite(unixSec)) return '';
  return new Date(unixSec * 1000).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}
