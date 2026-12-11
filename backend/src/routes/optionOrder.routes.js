import { Router } from 'express';
import * as optionsController from '../controllers/options.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validation.middleware.js';
import {
  modifyOptionOrderSchema,
  optionOrdersQuerySchema,
  placeOptionOrderSchema,
} from '../validators/options.validator.js';

const router = Router();

router.use(requireAuth);

router.get('/', validate({ query: optionOrdersQuerySchema }), optionsController.getOptionsAccount);
router.post('/', validate({ body: placeOptionOrderSchema }), optionsController.placeOrder);
router.patch('/:id', validate({ body: modifyOptionOrderSchema }), optionsController.modifyOrder);
router.patch('/:id/cancel', optionsController.cancelOrder);

export default router;
