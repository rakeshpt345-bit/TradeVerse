import { z } from 'zod';

export const placeOrderSchema = z
  .object({
    symbol: z
      .string({ required_error: 'Stock symbol is required' })
      .trim()
      .toUpperCase()
      .min(1, 'Stock symbol is required')
      .max(20, 'Invalid stock symbol'),
    exchange: z
      .string({ required_error: 'Exchange is required' })
      .trim()
      .toUpperCase()
      .refine((val) => val === 'NSE' || val === 'BSE', {
        message: 'Exchange must be NSE or BSE',
      }),
    side: z
      .string({ required_error: 'Order side is required' })
      .trim()
      .toUpperCase()
      .refine((val) => val === 'BUY' || val === 'SELL', {
        message: 'Side must be BUY or SELL',
      }),
    orderType: z
      .string({ required_error: 'Order type is required' })
      .trim()
      .toUpperCase()
      .refine((val) => val === 'MARKET' || val === 'LIMIT', {
        message: 'Order type must be MARKET or LIMIT',
      }),
    quantity: z
      .number({ required_error: 'Quantity is required' })
      .int('Quantity must be a whole number')
      .positive('Quantity must be greater than 0')
      .max(100000, 'Maximum order quantity is 1,00,000 shares'),
    limitPrice: z
      .number()
      .positive('Limit price must be greater than ₹0.00')
      .optional(),
    idempotencyKey: z.string().trim().max(120).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.orderType === 'LIMIT' && (typeof data.limitPrice !== 'number' || data.limitPrice <= 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['limitPrice'],
        message: 'A positive limitPrice is required for LIMIT orders',
      });
    }
  });

export const watchlistItemSchema = z.object({
  symbol: z
    .string({ required_error: 'Stock symbol is required' })
    .trim()
    .toUpperCase()
    .min(1, 'Stock symbol is required')
    .max(20),
  exchange: z
    .string()
    .trim()
    .toUpperCase()
    .default('NSE')
    .refine((val) => val === 'NSE' || val === 'BSE', {
      message: 'Exchange must be NSE or BSE',
    }),
});
