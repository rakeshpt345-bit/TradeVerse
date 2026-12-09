import { getMarketDataProvider } from '../services/marketData.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getIndices = asyncHandler(async (_req, res) => {
  const provider = getMarketDataProvider();
  const indices = await provider.getIndices();
  return res.status(200).json({
    indices,
    source: 'SIMULATED',
    timestamp: new Date().toISOString(),
  });
});

export const getStocks = asyncHandler(async (req, res) => {
  const provider = getMarketDataProvider();
  const stocks = await provider.getStocks(req.query);
  return res.status(200).json({
    stocks,
    source: 'SIMULATED',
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
    source: 'SIMULATED',
    timestamp: new Date().toISOString(),
  });
});
