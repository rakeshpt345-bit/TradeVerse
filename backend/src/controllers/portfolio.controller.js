import * as portfolioService from '../services/portfolio.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getPortfolio = asyncHandler(async (req, res) => {
  const result = await portfolioService.getPortfolioForUser(req.user._id);
  return res.status(200).json({
    ...result,
    source: 'SIMULATED',
    timestamp: new Date().toISOString(),
  });
});

export const getPerformance = asyncHandler(async (req, res) => {
  const range = String(req.query.range || '3M').toUpperCase();
  const result = await portfolioService.getPortfolioPerformanceForUser(
    req.user._id,
    range
  );
  return res.status(200).json({
    ...result,
    source: 'SIMULATED',
    timestamp: new Date().toISOString(),
  });
});
