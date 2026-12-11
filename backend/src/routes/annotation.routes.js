import { Router } from 'express';
import * as annotationController from '../controllers/annotation.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validation.middleware.js';
import {
  annotationSymbolParamsSchema,
  saveAnnotationsBodySchema,
} from '../validators/annotation.validator.js';

const router = Router();

router.use(requireAuth);

router.get(
  '/:symbol',
  validate({ params: annotationSymbolParamsSchema }),
  annotationController.getAnnotations
);

router.put(
  '/:symbol',
  validate({ params: annotationSymbolParamsSchema, body: saveAnnotationsBodySchema }),
  annotationController.saveAnnotations
);

router.delete(
  '/:symbol',
  validate({ params: annotationSymbolParamsSchema }),
  annotationController.clearAnnotations
);

export default router;
