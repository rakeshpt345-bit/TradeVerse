import { z } from 'zod';

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, 'Color must be a valid hex value');

const pointSchema = z.object({
  time: z.number().finite(),
  price: z.number().finite().positive('Price must be greater than 0').max(100000000),
});

const drawingSchema = z
  .object({
    id: z.string().trim().min(1).max(80),
    tool: z.enum(['HLINE', 'HRAY', 'TRENDLINE', 'VLINE', 'RECTANGLE']),
    points: z.array(pointSchema).min(1).max(2),
    color: hexColorSchema.optional().default('#00B386'),
    label: z.string().trim().max(40).optional().default(''),
    lineWidth: z.number().int().min(1).max(5).optional().default(2),
    timeframe: z.string().trim().max(10).optional().default('1D'),
  })
  .superRefine((d, ctx) => {
    if ((d.tool === 'TRENDLINE' || d.tool === 'RECTANGLE') && d.points.length < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['points'],
        message: `${d.tool} requires 2 coordinate points`,
      });
    }
  });

const levelSchema = z.object({
  id: z.string().trim().min(1).max(80),
  levelType: z.enum(['SUPPORT', 'RESISTANCE', 'ENTRY', 'STOP_LOSS', 'TARGET']),
  price: z.number().finite().positive('Level price must be greater than 0').max(100000000),
  color: hexColorSchema.optional().default('#00B386'),
  label: z.string().trim().max(40).optional().default(''),
});

export const annotationSymbolParamsSchema = z.object({
  symbol: z
    .string()
    .trim()
    .toUpperCase()
    .min(1, 'Stock symbol is required')
    .max(20, 'Invalid stock symbol')
    .regex(/^[A-Z0-9._-]+$/, 'Invalid stock symbol format'),
});

export const saveAnnotationsBodySchema = z.object({
  drawings: z.array(drawingSchema).max(100, 'Maximum 100 drawings allowed per symbol').default([]),
  levels: z.array(levelSchema).max(50, 'Maximum 50 levels allowed per symbol').default([]),
});
