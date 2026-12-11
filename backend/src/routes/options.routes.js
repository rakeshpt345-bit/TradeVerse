import { Router } from 'express';
import * as optionsController from '../controllers/options.controller.js';
import { optionalAuth, requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validation.middleware.js';
import {
  exitOptionPositionSchema,
  modifyOptionOrderSchema,
  optionOrdersQuerySchema,
  optionQuoteQuerySchema,
  optionsChainQuerySchema,
  optionUnderlyingQuerySchema,
  placeOptionOrderSchema,
} from '../validators/options.validator.js';

const router = Router();

router.get('/underlyings', optionsController.getUnderlyings);
router.get(
  '/expiries',
  validate({ query: optionUnderlyingQuerySchema }),
  optionsController.getExpiries
);
router.get(
  '/chain',
  optionalAuth,
  validate({ query: optionsChainQuerySchema }),
  optionsController.getOptionsChain
);
router.get(
  '/quote',
  optionalAuth,
  validate({ query: optionQuoteQuerySchema }),
  optionsController.getContractQuote
);

router.get('/positions', requireAuth, optionsController.getOptionsAccount);
router.post(
  '/positions/:id/exit',
  requireAuth,
  validate({ body: exitOptionPositionSchema }),
  optionsController.exitPosition
);

router.get(
  '/orders',
  requireAuth,
  validate({ query: optionOrdersQuerySchema }),
  optionsController.getOptionsAccount
);
router.post(
  '/orders',
  requireAuth,
  validate({ body: placeOptionOrderSchema }),
  optionsController.placeOrder
);
router.patch(
  '/orders/:id',
  requireAuth,
  validate({ body: modifyOptionOrderSchema }),
  optionsController.modifyOrder
);
router.patch('/orders/:id/cancel', requireAuth, optionsController.cancelOrder);

export default router;
