import { Router } from 'express';
import * as authController from '../controllers/auth.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { createAuthRateLimiter } from '../middleware/rateLimit.middleware.js';
import { validate } from '../middleware/validation.middleware.js';
import { loginSchema, registerSchema } from '../validators/auth.validator.js';
import { updateProfileSchema } from '../validators/profile.validator.js';

export function createAuthRouter({ authRateMax = 25 } = {}) {
  const router = Router();
  const authLimiter = createAuthRateLimiter(authRateMax);

  router.post('/register', authLimiter, validate({ body: registerSchema }), authController.register);
  router.post('/login', authLimiter, validate({ body: loginSchema }), authController.login);
  router.post('/logout', requireAuth, authController.logout);
  router.get('/me', requireAuth, authController.me);
  router.put(
    '/profile',
    requireAuth,
    validate({ body: updateProfileSchema }),
    authController.updateProfile
  );

  return router;
}

export default createAuthRouter();
