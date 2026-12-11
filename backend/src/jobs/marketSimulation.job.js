import { performance } from 'node:perf_hooks';
import { getEnv } from '../config/environment.js';
import {
  getCanonicalOptionChain,
} from '../market-data/options/optionQuoteService.js';
import { SUPPORTED_OPTION_UNDERLYINGS } from '../market-data/options/optionSimulator.js';
import rollingSimulationEngine from '../market-data/rolling/rollingSimulationEngine.js';
import marketClockService from '../market-data/services/marketClockService.js';
import {
  getMarketDataProvider,
  isSimulatorMode,
} from '../services/marketData.service.js';
import {
  emitMarketIndexUpdate,
  emitMarketPriceUpdate,
  emitMarketStatus,
  emitOptionsChainUpdate,
  emitRollingUpdate,
} from '../sockets/market.socket.js';
import { logger } from '../utils/logger.js';
import { runLimitOrderMatchingCycle } from './limitOrder.job.js';

let simulationTimer = null;
let schedulerActive = false;
let tickInProgress = false;
let lastTickMetrics = {
  durationMs: 0,
  tickCount: 0,
  lastSuccessAt: null,
  lastErrorAt: null,
  consecutiveErrors: 0,
};

export function getSimulationJobMetrics() {
  return { ...lastTickMetrics };
}

export async function runMarketSimulationStep({ ignorePause = false } = {}) {
  const env = getEnv();
  if (!isSimulatorMode(env.MARKET_DATA_PROVIDER)) return null;

  if (!ignorePause && marketClockService.paused) {
    emitMarketStatus(marketClockService.getClockState());
    return { skipped: true, clock: marketClockService.getClockState() };
  }

  if (tickInProgress) {
    logger.warn('Skipped overlapping market simulation tick while previous tick is in flight', {
      tickCount: marketClockService.tickCount,
    });
    return { skipped: true, overlapping: true, clock: marketClockService.getClockState() };
  }

  tickInProgress = true;
  const startedAt = performance.now();

  try {
    const provider = getMarketDataProvider();
    if (typeof provider.simulateMarketTick !== 'function') return null;

    // 1. Persist stock updates first — any DB failure aborts before Socket.IO broadcasts
    const tickResult = await provider.simulateMarketTick();
    const { stockUpdates, indexUpdates, clock, persistedCount } = tickResult;

    // 2. Emit Socket.IO market streams ONLY after DB persistence has succeeded
    for (const update of stockUpdates) {
      emitMarketPriceUpdate(update);
    }
    for (const indexUpdate of indexUpdates) {
      emitMarketIndexUpdate(indexUpdate);
    }
    if (clock) {
      emitMarketStatus(clock);
    }

    const rollingStep = rollingSimulationEngine.stepTick();
    emitRollingUpdate(rollingStep);

    for (const optUnderlying of SUPPORTED_OPTION_UNDERLYINGS) {
      const idx = indexUpdates.find((i) => i.id === optUnderlying);
      if (idx) {
        const chain = await getCanonicalOptionChain({
          underlying: optUnderlying,
          spotPriceOverride: idx.value,
        });
        emitOptionsChainUpdate(optUnderlying, { chain });
      }
    }

    await runLimitOrderMatchingCycle();

    const durationMs = Number((performance.now() - startedAt).toFixed(2));
    lastTickMetrics = {
      durationMs,
      tickCount: clock?.tickCount ?? lastTickMetrics.tickCount,
      lastSuccessAt: new Date().toISOString(),
      lastErrorAt: lastTickMetrics.lastErrorAt,
      consecutiveErrors: 0,
    };

    if (durationMs > env.SIMULATION_INTERVAL_MS * 0.75) {
      logger.warn('Slow synthetic market simulation tick detected', {
        tickCount: clock?.tickCount,
        durationMs,
        intervalMs: env.SIMULATION_INTERVAL_MS,
        persistedCount,
      });
    } else if (clock?.tickCount === 1 || (clock?.tickCount || 0) % 12 === 0) {
      logger.info('Completed market simulation tick', {
        tickCount: clock?.tickCount,
        durationMs,
        persistedCount,
      });
    }

    return {
      stockUpdates,
      indexUpdates,
      clock,
      rollingStep,
      persistedCount,
      durationMs,
    };
  } catch (err) {
    const durationMs = Number((performance.now() - startedAt).toFixed(2));
    lastTickMetrics = {
      durationMs,
      tickCount: lastTickMetrics.tickCount,
      lastSuccessAt: lastTickMetrics.lastSuccessAt,
      lastErrorAt: new Date().toISOString(),
      consecutiveErrors: lastTickMetrics.consecutiveErrors + 1,
    };
    logger.error('Market simulation persistence failed; Socket.IO updates suppressed', {
      durationMs,
      consecutiveErrors: lastTickMetrics.consecutiveErrors,
      message: err.message,
    });
    return {
      error: true,
      message: err.message,
      durationMs,
    };
  } finally {
    tickInProgress = false;
  }
}

function scheduleNextTick(delayMs) {
  if (!schedulerActive) return;
  simulationTimer = setTimeout(async () => {
    if (!schedulerActive) return;
    const result = await runMarketSimulationStep();
    if (!schedulerActive) return;

    const env = getEnv();
    const elapsedMs = Number(result?.durationMs || 0);
    // Keep effective cadence aligned to SIMULATION_INTERVAL_MS without overlapping slow ticks
    const nextDelay = Math.max(250, env.SIMULATION_INTERVAL_MS - Math.round(elapsedMs));
    scheduleNextTick(nextDelay);
  }, delayMs);
}

export function startMarketSimulationJob() {
  if (schedulerActive) return;
  const env = getEnv();
  if (!isSimulatorMode(env.MARKET_DATA_PROVIDER) || env.NODE_ENV === 'test') {
    return;
  }

  schedulerActive = true;
  scheduleNextTick(env.SIMULATION_INTERVAL_MS);

  logger.info('Started centralized synthetic market simulation clock', {
    intervalMs: env.SIMULATION_INTERVAL_MS,
    timezone: env.MARKET_TIMEZONE,
  });
}

export function stopMarketSimulationJob() {
  schedulerActive = false;
  if (simulationTimer) {
    clearTimeout(simulationTimer);
    simulationTimer = null;
  }
}
