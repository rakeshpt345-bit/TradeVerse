import http from 'node:http';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { getEnv } from './config/environment.js';
import {
  startMarketSimulationJob,
  stopMarketSimulationJob,
} from './jobs/marketSimulation.job.js';
import {
  startReplaySimulationJob,
  stopReplaySimulationJob,
} from './jobs/replaySimulation.job.js';
import { seedStocks } from './scripts/seedStocks.js';
import { initSocketServer } from './sockets/socket.js';
import { logger } from './utils/logger.js';
import { createApp } from './app.js';

async function bootstrap() {
  const env = getEnv();
  await connectDatabase(env.MONGODB_URI);

  const seedSummary = await seedStocks();
  logger.info('Verified market stock universe', seedSummary);

  const app = createApp();
  const server = http.createServer(app);
  initSocketServer(server);
  startMarketSimulationJob();
  startReplaySimulationJob();

  server.listen(env.PORT, () => {
    logger.info(`TradeVerse backend listening on port ${env.PORT}`, {
      env: env.NODE_ENV,
      provider: env.MARKET_DATA_PROVIDER,
    });
  });

  const shutdown = async (signal) => {
    logger.info(`Received ${signal}, shutting down gracefully...`);
    stopMarketSimulationJob();
    stopReplaySimulationJob();
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.error('Fatal server startup error', { message: err.message });
  process.exit(1);
});
