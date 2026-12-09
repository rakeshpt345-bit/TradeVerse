export { calculateVirtualCharges, roundMoney } from './money';

/**
 * Format a number in Indian numbering system (e.g., 10,00,000 or 1,548.75)
 */
export function formatINR(value, { decimals = 2, showSign = false } = {}) {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return '₹0.00';

  const absNum = Math.abs(num);
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(absNum);

  if (num < 0) return `-₹${formatted}`;
  if (showSign && num > 0) return `+₹${formatted}`;
  return `₹${formatted}`;
}

export function formatINRCompact(value) {
  const num = Number(value ?? 0);
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)} Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(2)} L`;
  return formatINR(num, { decimals: 0 });
}

export function formatNumber(value, decimals = 2) {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return '0';
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num);
}

export function formatVolume(volume) {
  const num = Number(volume ?? 0);
  if (num >= 1e7) return `${(num / 1e7).toFixed(2)} Cr`;
  if (num >= 1e5) return `${(num / 1e5).toFixed(2)} L`;
  if (num >= 1e3) return `${(num / 1e3).toFixed(1)} K`;
  return String(num);
}

export function formatPercent(value, { showSign = true, decimals = 2 } = {}) {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return '0.00%';
  const prefix = showSign && num > 0 ? '+' : '';
  return `${prefix}${num.toFixed(decimals)}%`;
}

export function formatTimestamp(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}
