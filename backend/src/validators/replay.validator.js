import { z } from 'zod';

export const createReplaySessionSchema = z.object({
  symbol: z.string().trim().toUpperCase().min(1).max(24).optional().default('RELIANCE'),
  exchange: z.enum(['NSE', 'BSE']).optional().default('NSE'),
  timeframe: z
    .enum(['1m', '5m', '15m', '30m', '1h', '1D'])
    .optional()
    .default('5m'),
  title: z.string().trim().max(120).optional(),
  totalCandles: z.coerce.number().int().min(20).max(120).optional().default(60),
  speed: z.coerce.number().refine((v) => [1, 2, 5, 10].includes(v)).optional().default(1),
});

export const replaySpeedSchema = z.object({
  speed: z.coerce.number().refine((v) => [1, 2, 5, 10].includes(v), {
    message: 'Replay speed must be 1, 2, 5, or 10',
  }),
});

export const replaySeekSchema = z.object({
  index: z.coerce.number().int().min(0).max(200),
});

export const placeReplayOrderSchema = z
  .object({
    side: z.enum(['BUY', 'SELL']),
    orderType: z.enum(['MARKET', 'LIMIT']).optional().default('MARKET'),
    quantity: z.coerce.number().int().positive().max(100000),
    limitPrice: z.coerce.number().positive().optional(),
    idempotencyKey: z.string().trim().max(120).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.orderType === 'LIMIT' && (!data.limitPrice || data.limitPrice <= 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['limitPrice'],
        message: 'Positive limitPrice is required for LIMIT replay orders',
      });
    }
  });
