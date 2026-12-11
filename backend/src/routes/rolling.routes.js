import { Router } from 'express';
import * as rollingController from '../controllers/rolling.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validation.middleware.js';
import { candlesQuerySchema, stockSymbolParamsSchema } from '../validators/market.validator.js';

const router = Router();

router.get('/status', rollingController.getStatus);
router.get('/quotes', rollingController.getQuotes);
router.get(
  '/candles/:symbol',
  validate({ params: stockSymbolParamsSchema, query: candlesQuerySchema }),
  rollingController.getCandles
);
router.post('/pause', requireAuth, rollingController.pauseRolling);
router.post('/resume', requireAuth, rollingController.resumeRolling);
router.post('/step', requireAuth, rollingController.stepRolling);

export default router;
