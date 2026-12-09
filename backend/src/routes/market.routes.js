import { Router } from 'express';
import * as marketController from '../controllers/market.controller.js';
import { validate } from '../middleware/validation.middleware.js';
import {
  candlesQuerySchema,
  marketStocksQuerySchema,
  stockDetailsQuerySchema,
  stockSymbolParamsSchema,
} from '../validators/market.validator.js';

const router = Router();

router.get('/indices', marketController.getIndices);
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
