import { getEnv } from './environment.js';

export function getAllowedOrigins() {
  const raw = getEnv().CLIENT_URL || 'http://localhost:5173';
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export function createCorsOptions() {
  const allowlist = getAllowedOrigins();
  return {
    origin(origin, callback) {
      // Allow non-browser / same-origin requests without Origin header
      if (!origin || allowlist.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} not allowed by CORS policy`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  };
}
