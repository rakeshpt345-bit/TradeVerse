/**
 * Integer-paise financial precision utilities.
 * All persisted monetary values and calculations operate strictly in integer paise (₹1 = 100 paise).
 */

export function rupeesToPaise(rupees) {
  const num = Number(rupees);
  if (!Number.isFinite(num)) {
    throw new Error('Invalid monetary amount');
  }
  return Math.round(num * 100);
}

export function paiseToRupees(paise) {
  const num = Number(paise);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num) / 100;
}

export function multiplyPaise(unitPricePaise, quantity) {
  const price = Math.round(Number(unitPricePaise));
  const qty = Math.floor(Number(quantity));
  if (!Number.isInteger(price) || !Number.isInteger(qty) || qty < 0) {
    throw new Error('Invalid price or quantity for multiplication');
  }
  return price * qty;
}

/**
 * Server-side virtual charges policy.
 * Configurable via VIRTUAL_TRADING_CHARGES_BPS (basis points: 100 bps = 1%).
 * Default is 0 bps unless configured.
 */
export function calculateVirtualChargesPaise(orderValuePaise, chargesBps = 0) {
  const value = Math.max(0, Math.round(Number(orderValuePaise) || 0));
  const bps = Math.max(0, Math.round(Number(chargesBps) || 0));
  if (value === 0 || bps === 0) return 0;
  return Math.round((value * bps) / 10000);
}

export function createHoldingKey(symbol, exchange = 'NSE') {
  return `${String(symbol || '').trim().toUpperCase()}:${String(exchange || 'NSE')
    .trim()
    .toUpperCase()}`;
}
