import ChartAnnotation from '../models/ChartAnnotation.js';
import Stock from '../models/Stock.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const INDEX_SYMBOLS = new Set(['NIFTY50', 'SENSEX']);

async function assertStockSymbolExists(symbol) {
  if (INDEX_SYMBOLS.has(symbol)) return;
  const exists = await Stock.exists({ symbol });
  if (!exists) {
    throw new ApiError(404, `Stock "${symbol}" was not found.`, 'STOCK_NOT_FOUND');
  }
}

export const getAnnotations = asyncHandler(async (req, res) => {
  const { symbol } = req.params;
  await assertStockSymbolExists(symbol);

  const doc = await ChartAnnotation.findOne({ userId: req.user._id, symbol });

  if (!doc) {
    return res.status(200).json({
      symbol,
      drawings: [],
      levels: [],
      updatedAt: null,
    });
  }

  return res.status(200).json(doc.toFrontendObject());
});

export const saveAnnotations = asyncHandler(async (req, res) => {
  const { symbol } = req.params;
  const { drawings, levels } = req.body;
  await assertStockSymbolExists(symbol);

  const doc = await ChartAnnotation.findOneAndUpdate(
    { userId: req.user._id, symbol },
    {
      $set: {
        drawings,
        levels,
      },
      $setOnInsert: {
        userId: req.user._id,
        symbol,
      },
    },
    { upsert: true, new: true, runValidators: true }
  );

  return res.status(200).json(doc.toFrontendObject());
});

export const clearAnnotations = asyncHandler(async (req, res) => {
  const { symbol } = req.params;
  await assertStockSymbolExists(symbol);

  await ChartAnnotation.deleteOne({ userId: req.user._id, symbol });

  return res.status(200).json({
    symbol,
    drawings: [],
    levels: [],
    updatedAt: new Date().toISOString(),
  });
});
