/**
 * Validates OHLC candles, chronological order, and positive synthetic quotes.
 */

export function validateCandle(candle) {
  if (!candle || typeof candle !== 'object') {
    throw new Error('Candle entry must be an object');
  }
  const { time, open, high, low, close, volume = 0 } = candle;
  if (!Number.isFinite(time) || time <= 0) {
    throw new Error(`Invalid candle timestamp: ${time}`);
  }
  for (const [label, value] of [
    ['open', open],
    ['high', high],
    ['low', low],
    ['close', close],
  ]) {
    if (!Number.isFinite(value) || value <= 0) {
      throw new Error(`Candle ${label} must be a positive finite number`);
    }
  }
  if (high < Math.max(open, close) || low > Math.min(open, close) || high < low) {
    throw new Error('Candle violates OHLC bounds (low <= open,close <= high)');
  }
  if (!Number.isFinite(volume) || volume < 0) {
    throw new Error('Candle volume cannot be negative');
  }
  return true;
}

export function validateCandleSeries(candles = []) {
  if (!Array.isArray(candles)) {
    throw new Error('Candle series must be an array');
  }
  let prevTime = -Infinity;
  for (const candle of candles) {
    validateCandle(candle);
    if (candle.time <= prevTime) {
      throw new Error('Candle timestamps must be strictly increasing without duplicates');
    }
    prevTime = candle.time;
  }
  return true;
}

export function normalizeCandle(raw) {
  const open = Number(Number(raw.open).toFixed(2));
  const close = Number(Number(raw.close).toFixed(2));
  const rawHigh = Number(Number(raw.high).toFixed(2));
  const rawLow = Number(Number(raw.low).toFixed(2));
  const high = Number(Math.max(rawHigh, open, close).toFixed(2));
  const low = Number(Math.max(0.05, Math.min(rawLow, open, close)).toFixed(2));
  const volume = Math.max(0, Math.round(Number(raw.volume) || 0));

  return {
    time: Math.floor(Number(raw.time)),
    open,
    high,
    low,
    close,
    volume,
  };
}
