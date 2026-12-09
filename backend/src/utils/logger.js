const REDACTED_KEYS = new Set([
  'password',
  'passwordHash',
  'token',
  'jwt',
  'JWT_SECRET',
  'MONGODB_URI',
  'authorization',
]);

function sanitizeMeta(meta) {
  if (!meta || typeof meta !== 'object') return meta;
  const out = Array.isArray(meta) ? [] : {};
  for (const [k, v] of Object.entries(meta)) {
    if (REDACTED_KEYS.has(k)) {
      out[k] = '[REDACTED]';
    } else if (v && typeof v === 'object') {
      out[k] = sanitizeMeta(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export const logger = {
  info(message, meta) {
    if (process.env.NODE_ENV === 'test') return;
    if (meta !== undefined) {
      console.info(`[TradeVerse] ${message}`, sanitizeMeta(meta));
    } else {
      console.info(`[TradeVerse] ${message}`);
    }
  },
  warn(message, meta) {
    if (process.env.NODE_ENV === 'test') return;
    if (meta !== undefined) {
      console.warn(`[TradeVerse] ${message}`, sanitizeMeta(meta));
    } else {
      console.warn(`[TradeVerse] ${message}`);
    }
  },
  error(message, meta) {
    if (meta !== undefined) {
      console.error(`[TradeVerse] ${message}`, sanitizeMeta(meta));
    } else {
      console.error(`[TradeVerse] ${message}`);
    }
  },
};
