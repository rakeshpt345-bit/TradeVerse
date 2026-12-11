import { z } from 'zod';

export const optionUnderlyingQuerySchema = z.object({
  underlying: z.string().trim().toUpperCase().optional().default('NIFTY50'),
});

export const optionsChainQuerySchema = z.object({
  underlying: z.string().trim().toUpperCase().optional().default('NIFTY50'),
  expiry: z.string().trim().optional(),
  replaySessionId: z.string().trim().optional(),
});

export const optionQuoteQuerySchema = z.object({
  contractSymbol: z.string().trim().toUpperCase().optional(),
  underlying: z.string().trim().toUpperCase().optional(),
  expiry: z.string().trim().optional(),
  expiryDate: z.string().trim().optional(),
  strikePrice: z.coerce.number().positive().optional(),
  optionType: z.enum(['CE', 'PE']).optional(),
  replaySessionId: z.string().trim().optional(),
});

export const optionOrdersQuerySchema = z.object({
  status: z.enum(['ALL', 'PENDING', 'HISTORY']).optional().default('ALL'),
});

export const placeOptionOrderSchema = z
  .object({
    contractSymbol: z.string().trim().toUpperCase().optional(),
    underlying: z.string().trim().toUpperCase().min(1),
    expiryDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'expiryDate must be YYYY-MM-DD'),
    strikePrice: z.coerce.number().positive(),
    optionType: z.enum(['CE', 'PE']),
    side: z.enum(['BUY', 'SELL']),
    orderType: z
      .enum(['MARKET', 'LIMIT', 'STOP_LOSS', 'STOP_LIMIT', 'TARGET'])
      .optional()
      .default('MARKET'),
    lots: z.coerce.number().int().positive().max(500).optional(),
    quantity: z.coerce.number().int().positive().max(50000).optional(),
    limitPrice: z.coerce.number().positive().optional(),
    triggerPrice: z.coerce.number().positive().optional(),
    idempotencyKey: z.string().trim().max(120).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.quantity === undefined && data.lots === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['quantity'],
        message: 'Specify a positive quantity or lots value.',
      });
    }
    if (data.orderType === 'LIMIT' && (!data.limitPrice || data.limitPrice <= 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['limitPrice'],
        message: 'Positive limitPrice is required for LIMIT option orders',
      });
    }
    if (
      (data.orderType === 'STOP_LOSS' || data.orderType === 'TARGET') &&
      (!data.triggerPrice || data.triggerPrice <= 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['triggerPrice'],
        message: `Positive triggerPrice is required for ${data.orderType} option orders`,
      });
    }
    if (data.orderType === 'STOP_LIMIT') {
      if (!data.triggerPrice || data.triggerPrice <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['triggerPrice'],
          message: 'Positive triggerPrice is required for STOP_LIMIT option orders',
        });
      }
      if (!data.limitPrice || data.limitPrice <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['limitPrice'],
          message: 'Positive limitPrice is required for STOP_LIMIT option orders',
        });
      }
    }
  });

export const modifyOptionOrderSchema = z
  .object({
    quantity: z.coerce.number().int().positive().max(50000).optional(),
    limitPrice: z.coerce.number().positive().optional(),
    triggerPrice: z.coerce.number().positive().optional(),
  })
  .refine(
    (data) =>
      data.quantity !== undefined ||
      data.limitPrice !== undefined ||
      data.triggerPrice !== undefined,
    { message: 'Provide quantity, limitPrice, or triggerPrice to modify the order.' }
  );

export const exitOptionPositionSchema = z
  .object({
    quantity: z.coerce.number().int().positive().max(50000).optional(),
    orderType: z.enum(['MARKET', 'LIMIT']).optional().default('MARKET'),
    limitPrice: z.coerce.number().positive().optional(),
    idempotencyKey: z.string().trim().max(120).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.orderType === 'LIMIT' && (!data.limitPrice || data.limitPrice <= 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['limitPrice'],
        message: 'Positive limitPrice is required for LIMIT exit orders.',
      });
    }
  });
