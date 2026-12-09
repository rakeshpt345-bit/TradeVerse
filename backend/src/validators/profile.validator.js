import { z } from 'zod';

export const updateProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(80)
      .optional(),
    experienceLevel: z
      .enum(['Beginner Learner', 'Intermediate Learner', 'Strategy Practitioner'])
      .optional(),
    preferredExchange: z.enum(['NSE', 'BSE']).optional(),
    defaultOrderType: z.enum(['MARKET', 'LIMIT']).optional(),
    notificationsEnabled: z.boolean().optional(),
  })
  .strict(); // Blocks mass assignment of wallet/role/userId fields!
