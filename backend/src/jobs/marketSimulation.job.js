import { getEnv } from '../config/environment.js';
import { getMarketDataProvider } from '../services/marketData.service.js';
import { emitMarketIndexUpdate, emitMarketPriceUpdate } from '../sockets/market.socket.js';
import { logger } from '../utils/logger.js';
import { runLimitOrderMatchingCycle } from './limitOrder.job.js';

let simulationTimer = null;

export async function runMarketSimulationStep() {
  const env = getEnv();
  if (env.MARKET_DATA_PROVIDER !== 'simulated') return null;

  const provider = getMarketDataProvider();
  if (typeof provider.simulateMarketTick !== 'function') return null;

  const { stockUpdates, indexUpdates } = await provider.simulateMarketTick();

  for (const update of stockUpdates) {
    emitMarketPriceUpdate(update);
  }
  for (const indexUpdate of indexUpdates) {
    emitMarketIndexUpdate(indexUpdate);
  }

  await runLimitOrderMatchingCycle();
  return { stockUpdates, indexUpdates };
}

export function startMarketSimulationJob() {
  if (simulationTimer) return;
  const env = getEnv();
  if (env.MARKET_DATA_PROVIDER !== 'simulated' || env.NODE_ENV === 'test') {
    return;
  }

  simulationTimer = setInterval(() => {
    runMarketSimulationStep().catch((err) => {
      logger.error('Market simulation tick failed', { message: err.message });
    });
  }, env.SIMULATION_INTERVAL_MS);

  logger.info('Started simulated market price engine', {
    intervalMs: env.SIMULATION_INTERVAL_MS,
  });
}

export function stopMarketSimulationJob() {
  if (simulationTimer) {
    clearInterval(simulationTimer);
    simulationTimer = null;
  }
}
