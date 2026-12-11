import { evaluateDataEligibility } from '../market-data/policy/dataEligibilityService.js';
import {
  SYNTHETIC_DATA_MODE,
  SYNTHETIC_SOURCE_TYPE,
} from '../market-data/sample-data/instruments.js';
import marketClockService from '../market-data/services/marketClockService.js';
import { getMarketDataProvider } from '../services/marketData.service.js';
import { emitMarketStatus } from '../sockets/market.socket.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getIndices = asyncHandler(async (_req, res) => {
  const provider = getMarketDataProvider();
  const indices = await provider.getIndices();
  return res.status(200).json({
    indices,
    source: 'SIMULATED',
    sourceType: SYNTHETIC_SOURCE_TYPE,
    dataMode: SYNTHETIC_DATA_MODE,
    simulationLabel: 'SYNTHETIC DATA',
    clock: marketClockService.getClockState(),
    timestamp: new Date().toISOString(),
  });
});

export const getStocks = asyncHandler(async (req, res) => {
  const provider = getMarketDataProvider();
  const stocks = await provider.getStocks(req.query);
  return res.status(200).json({
    stocks,
    source: 'SIMULATED',
    sourceType: SYNTHETIC_SOURCE_TYPE,
    dataMode: SYNTHETIC_DATA_MODE,
    simulationLabel: 'SYNTHETIC DATA',
    timestamp: new Date().toISOString(),
  });
});

export const getStockDetails = asyncHandler(async (req, res) => {
  const provider = getMarketDataProvider();
  const { symbol } = req.params;
  const { exchange } = req.query;
  const [stock, candles] = await Promise.all([
    provider.getStock(symbol, exchange),
    provider.getCandles(symbol, '1D', exchange),
  ]);
  return res.status(200).json({
    stock: { ...stock, candles },
    source: 'SIMULATED',
    sourceType: SYNTHETIC_SOURCE_TYPE,
    dataMode: SYNTHETIC_DATA_MODE,
    simulationLabel: 'SYNTHETIC DATA',
    timestamp: new Date().toISOString(),
  });
});

export const getCandles = asyncHandler(async (req, res) => {
  const provider = getMarketDataProvider();
  const { symbol } = req.params;
  const { timeframe, exchange } = req.query;
  const candles = await provider.getCandles(symbol, timeframe, exchange);
  return res.status(200).json({
    candles,
    timeframe,
    source: 'SIMULATED',
    sourceType: SYNTHETIC_SOURCE_TYPE,
    dataMode: SYNTHETIC_DATA_MODE,
    simulationLabel: 'SYNTHETIC DATA',
    timestamp: new Date().toISOString(),
  });
});

export const getIndexDetails = asyncHandler(async (req, res) => {
  const provider = getMarketDataProvider();
  const { indexId } = req.params;
  const [index, candles] = await Promise.all([
    provider.getIndex(indexId),
    provider.getIndexCandles(indexId, '1D'),
  ]);
  return res.status(200).json({
    index: { ...index, candles },
    source: 'SIMULATED',
    sourceType: SYNTHETIC_SOURCE_TYPE,
    dataMode: SYNTHETIC_DATA_MODE,
    simulationLabel: 'SYNTHETIC DATA',
    timestamp: new Date().toISOString(),
  });
});

export const getIndexCandles = asyncHandler(async (req, res) => {
  const provider = getMarketDataProvider();
  const { indexId } = req.params;
  const { timeframe } = req.query;
  const candles = await provider.getIndexCandles(indexId, timeframe);
  return res.status(200).json({
    candles,
    timeframe,
    source: 'SIMULATED',
    sourceType: SYNTHETIC_SOURCE_TYPE,
    dataMode: SYNTHETIC_DATA_MODE,
    simulationLabel: 'SYNTHETIC DATA',
    timestamp: new Date().toISOString(),
  });
});

export const getSimulationClock = asyncHandler(async (_req, res) => {
  return res.status(200).json({
    clock: marketClockService.getClockState(),
    source: 'SIMULATED',
    sourceType: SYNTHETIC_SOURCE_TYPE,
    dataMode: SYNTHETIC_DATA_MODE,
    timestamp: new Date().toISOString(),
  });
});

export const pauseSimulationClock = asyncHandler(async (_req, res) => {
  const clock = marketClockService.pause();
  emitMarketStatus(clock);
  return res.status(200).json({
    clock,
    source: 'SIMULATED',
    timestamp: new Date().toISOString(),
  });
});

export const resumeSimulationClock = asyncHandler(async (_req, res) => {
  const clock = marketClockService.resume();
  emitMarketStatus(clock);
  return res.status(200).json({
    clock,
    source: 'SIMULATED',
    timestamp: new Date().toISOString(),
  });
});

export const setSimulationClockSpeed = asyncHandler(async (req, res) => {
  const clock = marketClockService.setSpeed(req.body.speed);
  emitMarketStatus(clock);
  return res.status(200).json({
    clock,
    source: 'SIMULATED',
    timestamp: new Date().toISOString(),
  });
});

export const getDataEligibility = asyncHandler(async (_req, res) => {
  const eligibility = evaluateDataEligibility();
  return res.status(200).json({
    eligibility,
    source: 'SIMULATED',
    timestamp: new Date().toISOString(),
  });
});
