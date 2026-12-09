import Watchlist from '../models/Watchlist.js';
import { getAuthoritativeStockDoc } from '../services/marketData.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getWatchlist = asyncHandler(async (req, res) => {
  const docs = await Watchlist.find({ userId: req.user._id }).sort({ createdAt: 1 });
  return res.status(200).json({
    items: docs.map((d) => d.toFrontendObject()),
    source: 'SIMULATED',
    timestamp: new Date().toISOString(),
  });
});

export const addToWatchlist = asyncHandler(async (req, res) => {
  const { symbol, exchange } = req.body;
  await getAuthoritativeStockDoc(symbol, exchange);

  const itemDoc = await Watchlist.findOneAndUpdate(
    { userId: req.user._id, symbol, exchange },
    { $setOnInsert: { userId: req.user._id, symbol, exchange } },
    { upsert: true, new: true }
  );

  const allDocs = await Watchlist.find({ userId: req.user._id }).sort({ createdAt: 1 });

  return res.status(201).json({
    item: itemDoc.toFrontendObject(),
    items: allDocs.map((d) => d.toFrontendObject()),
    source: 'SIMULATED',
    timestamp: new Date().toISOString(),
  });
});

export const removeFromWatchlist = asyncHandler(async (req, res) => {
  const symbol = String(req.params.symbol || '').trim().toUpperCase();
  const exchange = String(req.query.exchange || 'NSE').trim().toUpperCase();

  await Watchlist.deleteOne({ userId: req.user._id, symbol, exchange });
  const allDocs = await Watchlist.find({ userId: req.user._id }).sort({ createdAt: 1 });

  return res.status(200).json({
    symbol,
    exchange,
    items: allDocs.map((d) => d.toFrontendObject()),
    source: 'SIMULATED',
    timestamp: new Date().toISOString(),
  });
});
