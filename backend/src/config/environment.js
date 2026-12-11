import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const booleanFlagSchema = z
  .union([z.boolean(), z.string()])
  .optional()
  .transform((val) => {
    if (typeof val === 'boolean') return val;
    return String(val || '').trim().toLowerCase() === 'true';
  });

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  CLIENT_URL: z.string().default('http://localhost:5173'),
  MARKET_DATA_PROVIDER: z
    .enum(['simulated', 'simulator', 'authorized', 'licensed'])
    .default('simulated'),
  MARKET_DATA_MODE: z.enum(['simulated']).default('simulated'),
  EXCHANGE_DATA_ENABLED: booleanFlagSchema,
  EXCHANGE_DATA_LICENSE_STATUS: z
    .enum(['not_approved', 'pending', 'approved'])
    .default('not_approved'),
  OPTIONS_DATA_MODE: z.enum(['synthetic']).default('synthetic'),
  MARKET_TIMEZONE: z.string().trim().min(1).default('Asia/Kolkata'),
  SIMULATION_OFFSET_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  SIMULATION_SEED: z.string().trim().min(1).default('tradeverse-demo'),
  OPTIONS_RISK_FREE_RATE: z.coerce.number().min(0).max(0.25).default(0.065),
  OPTIONS_DEFAULT_IV: z.coerce.number().min(0.05).max(1.5).default(0.16),
  MARKET_DATA_API_KEY: z.string().optional().default(''),
  MARKET_DATA_STALE_AFTER_MS: z.coerce.number().int().positive().default(30000),
  SIMULATION_INTERVAL_MS: z.coerce.number().int().min(500).default(5000),
  VIRTUAL_INITIAL_BALANCE: z.coerce.number().int().positive().default(1000000),
  VIRTUAL_TRADING_CHARGES_BPS: z.coerce.number().int().min(0).max(500).default(0),
});

export function loadEnv(overrides = {}) {
  const merged = {
    PORT: process.env.PORT,
    NODE_ENV: process.env.NODE_ENV,
    MONGODB_URI: process.env.MONGODB_URI,
    JWT_SECRET: process.env.JWT_SECRET,
    JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN,
    CLIENT_URL: process.env.CLIENT_URL,
    MARKET_DATA_PROVIDER: process.env.MARKET_DATA_PROVIDER,
    MARKET_DATA_MODE: process.env.MARKET_DATA_MODE,
    EXCHANGE_DATA_ENABLED: process.env.EXCHANGE_DATA_ENABLED,
    EXCHANGE_DATA_LICENSE_STATUS: process.env.EXCHANGE_DATA_LICENSE_STATUS,
    OPTIONS_DATA_MODE: process.env.OPTIONS_DATA_MODE,
    MARKET_TIMEZONE: process.env.MARKET_TIMEZONE,
    SIMULATION_OFFSET_DAYS: process.env.SIMULATION_OFFSET_DAYS,
    SIMULATION_SEED: process.env.SIMULATION_SEED,
    OPTIONS_RISK_FREE_RATE: process.env.OPTIONS_RISK_FREE_RATE,
    OPTIONS_DEFAULT_IV: process.env.OPTIONS_DEFAULT_IV,
    MARKET_DATA_API_KEY: process.env.MARKET_DATA_API_KEY,
    MARKET_DATA_STALE_AFTER_MS: process.env.MARKET_DATA_STALE_AFTER_MS,
    SIMULATION_INTERVAL_MS: process.env.SIMULATION_INTERVAL_MS,
    VIRTUAL_INITIAL_BALANCE: process.env.VIRTUAL_INITIAL_BALANCE,
    VIRTUAL_TRADING_CHARGES_BPS: process.env.VIRTUAL_TRADING_CHARGES_BPS,
    ...overrides,
  };

  const parsed = envSchema.safeParse(merged);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  return parsed.data;
}

let cachedEnv = null;

export function getEnv() {
  if (!cachedEnv) {
    cachedEnv = loadEnv();
  }
  return cachedEnv;
}

export function resetEnvCache(overrides) {
  cachedEnv = loadEnv(overrides);
  return cachedEnv;
}
