import { Router } from 'express';
import * as marketController from '../controllers/market.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validation.middleware.js';
import {
  candlesQuerySchema,
  indexCandlesQuerySchema,
  indexIdParamsSchema,
  marketStocksQuerySchema,
  simulationSpeedBodySchema,
  stockDetailsQuerySchema,
  stockSymbolParamsSchema,
} from '../validators/market.validator.js';

const router = Router();

router.get('/clock', marketController.getSimulationClock);
router.post('/clock/pause', requireAuth, marketController.pauseSimulationClock);
router.post('/clock/resume', requireAuth, marketController.resumeSimulationClock);
router.post(
  '/clock/speed',
  requireAuth,
  validate({ body: simulationSpeedBodySchema }),
  marketController.setSimulationClockSpeed
);
router.get('/eligibility', marketController.getDataEligibility);

router.get('/indices', marketController.getIndices);
router.get(
  '/indices/:indexId',
  validate({ params: indexIdParamsSchema }),
  marketController.getIndexDetails
);
router.get(
  '/indices/:indexId/candles',
  validate({ params: indexIdParamsSchema, query: indexCandlesQuerySchema }),
  marketController.getIndexCandles
);
router.get(
  '/stocks',
  validate({ query: marketStocksQuerySchema }),
  marketController.getStocks
);
router.get(
  '/stocks/:symbol',
  validate({ params: stockSymbolParamsSchema, query: stockDetailsQuerySchema }),
  marketController.getStockDetails
);
router.get(
  '/stocks/:symbol/candles',
  validate({ params: stockSymbolParamsSchema, query: candlesQuerySchema }),
  marketController.getCandles
);

export default router;
