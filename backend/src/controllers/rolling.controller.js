import rollingSimulationEngine from '../market-data/rolling/rollingSimulationEngine.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getStatus = asyncHandler(async (_req, res) => {
  return res.status(200).json({
    rolling: rollingSimulationEngine.getStatus(),
    indices: rollingSimulationEngine.getRollingIndices(),
    source: 'SIMULATED',
    timestamp: new Date().toISOString(),
  });
});

export const getQuotes = asyncHandler(async (req, res) => {
  const { query = '', exchange = 'ALL', limit = 60 } = req.query;
  return res.status(200).json({
    rolling: rollingSimulationEngine.getStatus(),
    indices: rollingSimulationEngine.getRollingIndices(),
    quotes: rollingSimulationEngine.getRollingQuotes({
      query,
      exchange,
      limit: Math.min(100, Math.max(1, Number(limit) || 60)),
    }),
    source: 'SIMULATED',
    timestamp: new Date().toISOString(),
  });
});

export const getCandles = asyncHandler(async (req, res) => {
  const { symbol } = req.params;
  const { timeframe = '1D', exchange = 'NSE' } = req.query;
  const candles = rollingSimulationEngine.getRollingCandles(symbol, timeframe, exchange);
  if (!candles) {
    throw new ApiError(
      404,
      `Instrument "${symbol}" was not found for rolling simulation.`,
      'STOCK_NOT_FOUND'
    );
  }
  return res.status(200).json({
    rolling: rollingSimulationEngine.getStatus(),
    candles,
    timeframe,
    source: 'SIMULATED',
    timestamp: new Date().toISOString(),
  });
});

export const pauseRolling = asyncHandler(async (_req, res) => {
  return res.status(200).json({
    rolling: rollingSimulationEngine.pause(),
    source: 'SIMULATED',
    timestamp: new Date().toISOString(),
  });
});

export const resumeRolling = asyncHandler(async (_req, res) => {
  return res.status(200).json({
    rolling: rollingSimulationEngine.resume(),
    source: 'SIMULATED',
    timestamp: new Date().toISOString(),
  });
});

export const stepRolling = asyncHandler(async (_req, res) => {
  const result = rollingSimulationEngine.stepTick();
  return res.status(200).json({
    rolling: result.status,
    indices: result.indices,
    quotes: result.quotes,
    skipped: result.skipped,
    source: 'SIMULATED',
    timestamp: new Date().toISOString(),
  });
});
