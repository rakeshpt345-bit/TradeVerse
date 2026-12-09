import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { createCorsOptions } from './config/cors.js';
import * as walletController from './controllers/wallet.controller.js';
import { requireAuth } from './middleware/auth.middleware.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';
import { createApiRateLimiter } from './middleware/rateLimit.middleware.js';
import { sanitizeNoSql } from './middleware/validation.middleware.js';
import { createAuthRouter } from './routes/auth.routes.js';
import marketRoutes from './routes/market.routes.js';
import orderRoutes from './routes/order.routes.js';
import portfolioRoutes from './routes/portfolio.routes.js';
import userRoutes from './routes/user.routes.js';
import walletRoutes from './routes/wallet.routes.js';
import watchlistRoutes from './routes/watchlist.routes.js';

export function createApp({ authRateMax = 25, apiRateMax = 300 } = {}) {
  const app = express();

  app.use(helmet());
  app.use(cors(createCorsOptions()));
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));
  app.use(sanitizeNoSql);
  app.use('/api', createApiRateLimiter(apiRateMax));

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      success: true,
      service: 'tradeverse-backend',
      status: 'ok',
      paperTradingOnly: true,
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', createAuthRouter({ authRateMax }));
  app.use('/api/users', userRoutes);
  app.use('/api/wallet', walletRoutes);
  app.get('/api/transactions', requireAuth, walletController.getTradeTransactions);
  app.use('/api/market', marketRoutes);
  app.use('/api/orders', orderRoutes);
  app.use('/api/portfolio', portfolioRoutes);
  app.use('/api/watchlist', watchlistRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
