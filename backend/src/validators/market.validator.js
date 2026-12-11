import { z } from 'zod';

export const marketStocksQuerySchema = z.object({
  exchange: z.enum(['ALL', 'NSE', 'BSE']).optional().default('ALL'),
  query: z.string().trim().max(80).optional().default(''),
  sector: z.string().trim().max(80).optional().default('All Sectors'),
});

export const stockSymbolParamsSchema = z.object({
  symbol: z.string().trim().toUpperCase().min(1).max(20),
});

export const stockDetailsQuerySchema = z.object({
  exchange: z.enum(['NSE', 'BSE']).optional().default('NSE'),
});

export const candlesQuerySchema = z.object({
  timeframe: z
    .enum(['1m', '5m', '15m', '30m', '1h', '1D', '1W', '1M', '3M', '1Y'])
    .optional()
    .default('1D'),
  exchange: z.enum(['NSE', 'BSE']).optional().default('NSE'),
});

export const indexIdParamsSchema = z.object({
  indexId: z.string().trim().toUpperCase().min(1).max(30),
});

export const indexCandlesQuerySchema = z.object({
  timeframe: z
    .enum(['1m', '5m', '15m', '30m', '1h', '1D', '1W', '1M', '3M', '6M', '1Y', '5Y'])
    .optional()
    .default('1D'),
});

export const simulationSpeedBodySchema = z.object({
  speed: z.coerce.number().refine((v) => [1, 2, 5, 10].includes(v), {
    message: 'Simulation speed must be 1, 2, 5, or 10',
  }),
});
