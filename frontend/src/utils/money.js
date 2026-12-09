/**
 * Safe integer-paise monetary helpers for TradeVerse paper trading.
 * All calculations operate in integer paise (1 INR = 100 paise) to avoid IEEE-754 drift.
 */

export function toPaise(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function fromPaise(paise) {
  const num = Number(paise);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num) / 100;
}

export function roundMoney(amount) {
  return fromPaise(toPaise(amount));
}

export function addMoney(a, b) {
  return fromPaise(toPaise(a) + toPaise(b));
}

export function subMoney(a, b) {
  return fromPaise(toPaise(a) - toPaise(b));
}

export function mulMoney(price, qty) {
  const quantity = Math.floor(Number(qty) || 0);
  return fromPaise(toPaise(price) * quantity);
}

/**
 * Simulated NSE/BSE equity delivery charges for educational clarity.
 * Zero real money is involved.
 */
export function calculateVirtualCharges(orderValue) {
  const valuePaise = Math.max(0, toPaise(orderValue));
  if (valuePaise === 0) {
    return { brokerage: 0, stt: 0, exchangeFee: 0, gst: 0, total: 0 };
  }

  const value = fromPaise(valuePaise);
  const brokerage = roundMoney(Math.min(20, value * 0.0003));
  const stt = roundMoney(value * 0.001);
  const exchangeFee = roundMoney(value * 0.0000345);
  const gst = roundMoney((brokerage + exchangeFee) * 0.18);
  const total = roundMoney(brokerage + stt + exchangeFee + gst);

  return { brokerage, stt, exchangeFee, gst, total };
}

/**
 * Composite identity for exchange-specific holdings & watchlist entries.
 */
export function createHoldingKey(symbol, exchange = 'NSE') {
  return `${String(symbol || '').toUpperCase()}:${String(exchange || 'NSE').toUpperCase()}`;
}

export function parseHoldingKey(key) {
  const [symbol = '', exchange = 'NSE'] = String(key || '').split(':');
  return { symbol, exchange };
}
