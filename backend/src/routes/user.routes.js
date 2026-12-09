import { Router } from 'express';
import * as userController from '../controllers/user.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validation.middleware.js';
import { updateProfileSchema } from '../validators/profile.validator.js';

const router = Router();

router.use(requireAuth);
router.get('/profile', userController.getProfile);
router.put('/profile', validate({ body: updateProfileSchema }), userController.updateProfile);

export default router;
