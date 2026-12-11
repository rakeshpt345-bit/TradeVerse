import { getEnv } from '../../config/environment.js';
import { SYNTHETIC_DATA_MODE, SYNTHETIC_SOURCE_TYPE, SYNTHETIC_STOCK_UNIVERSE } from '../sample-data/instruments.js';
import { SYNTHETIC_INDICES } from '../sample-data/sampleIndexData.js';
import {
  createSeededRng,
  generateDeterministicOhlcCandles,
} from '../services/historicalCandleEngine.js';

/**
 * Rolling 30-Day-Offset Sample Simulation Engine.
 * Strictly a synthetic educational timeline shifted by a configurable calendar-day offset
 * (default 30 days via SIMULATION_OFFSET_DAYS).
 * Independent of Historical Replay and normal stock trading; NOT actual delayed exchange quotes.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

class RollingSimulationEngine {
  constructor() {
    this.reset();
  }

  reset() {
    const env = getEnv();
    this.offsetDays = env.SIMULATION_OFFSET_DAYS || 30;
    this.paused = false;
    this.tickCount = 0;
    this.referenceTimestampMs = Date.now();
    this.seed = `${env.SIMULATION_SEED || 'tradeverse-demo'}:rolling:${this.offsetDays}d`;
  }

  getSimulatedTimestampMs(refMs = this.referenceTimestampMs) {
    return refMs - this.offsetDays * DAY_MS;
  }

  getStatus() {
    const env = getEnv();
    this.offsetDays = env.SIMULATION_OFFSET_DAYS || 30;
    const simulatedMs = this.getSimulatedTimestampMs();
    return {
      mode: 'ROLLING_OFFSET_SIMULATION',
      paused: this.paused,
      tickCount: this.tickCount,
      offsetDays: this.offsetDays,
      timezone: env.MARKET_TIMEZONE || 'Asia/Kolkata',
      referenceTimestamp: new Date(this.referenceTimestampMs).toISOString(),
      simulatedTimestamp: new Date(simulatedMs).toISOString(),
      simulatedDateLabel: new Intl.DateTimeFormat('en-IN', {
        timeZone: env.MARKET_TIMEZONE || 'Asia/Kolkata',
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(simulatedMs)),
      source: 'SIMULATED',
      sourceType: SYNTHETIC_SOURCE_TYPE,
      dataMode: SYNTHETIC_DATA_MODE,
      simulationLabel: `SYNTHETIC ${this.offsetDays}-DAY OFFSET TIMELINE`,
      disclaimer:
        'Educational synthetic timeline generated with a configurable calendar-day offset. Does NOT represent actual historical or 30-day-delayed NSE/BSE exchange feeds.',
    };
  }

  pause() {
    this.paused = true;
    return this.getStatus();
  }

  resume() {
    this.paused = false;
    return this.getStatus();
  }

  stepTick(stepMs = null) {
    if (this.paused) {
      return { skipped: true, status: this.getStatus(), quotes: [], indices: [] };
    }
    const env = getEnv();
    const increment = Number.isFinite(stepMs)
      ? Math.max(1000, stepMs)
      : env.SIMULATION_INTERVAL_MS || 5000;
    this.tickCount += 1;
    this.referenceTimestampMs += increment;
    return {
      skipped: false,
      status: this.getStatus(),
      quotes: this.getRollingQuotes({ limit: 25 }),
      indices: this.getRollingIndices(),
    };
  }

  getRollingIndices() {
    const simulatedIso = new Date(this.getSimulatedTimestampMs()).toISOString();
    return SYNTHETIC_INDICES.map((idx) => {
      const rng = createSeededRng(`${this.seed}:idx:${idx.id}:${this.tickCount}`);
      const offsetDrift = (rng() - 0.5) * 0.03;
      const value = Number((idx.value * (0.97 + offsetDrift)).toFixed(2));
      const prevClose = idx.prevClose;
      const change = Number((value - prevClose).toFixed(2));
      const changePercent = Number(((change / prevClose) * 100).toFixed(2));
      return {
        id: idx.id,
        name: idx.name,
        symbol: idx.symbol,
        exchange: idx.exchange,
        value,
        change,
        changePercent,
        source: 'SIMULATED',
        sourceType: SYNTHETIC_SOURCE_TYPE,
        dataMode: SYNTHETIC_DATA_MODE,
        offsetDays: this.offsetDays,
        timestamp: simulatedIso,
      };
    });
  }

  getRollingQuotes({ query = '', exchange = 'ALL', limit = 60 } = {}) {
    const simulatedIso = new Date(this.getSimulatedTimestampMs()).toISOString();
    const q = String(query || '').trim().toLowerCase();

    const filtered = SYNTHETIC_STOCK_UNIVERSE.filter((item) => {
      if (!q) return true;
      return (
        item.symbol.toLowerCase().includes(q) ||
        item.companyName.toLowerCase().includes(q) ||
        item.sector.toLowerCase().includes(q)
      );
    }).slice(0, limit);

    return filtered.map((item) => {
      const targetEx = exchange === 'BSE' ? 'BSE' : 'NSE';
      const exFactor = targetEx === 'BSE' ? 1.0005 : 1;
      const rng = createSeededRng(
        `${this.seed}:stock:${item.symbol}:${targetEx}:${this.tickCount}`
      );
      const drift = (rng() - 0.5) * 0.04;
      const price = Number((item.price * exFactor * (0.97 + drift)).toFixed(2));
      const prevClose = Number((item.prevClose * exFactor * 0.97).toFixed(2));
      const change = Number((price - prevClose).toFixed(2));
      const changePercent =
        prevClose > 0 ? Number(((change / prevClose) * 100).toFixed(2)) : 0;

      return {
        symbol: item.symbol,
        name: item.companyName,
        sector: item.sector,
        exchange: targetEx,
        price,
        prevClose,
        change,
        changePercent,
        volume: Math.round(item.volume * (0.75 + rng() * 0.45)),
        source: 'SIMULATED',
        sourceType: SYNTHETIC_SOURCE_TYPE,
        dataMode: SYNTHETIC_DATA_MODE,
        simulationLabel: `SYNTHETIC ${this.offsetDays}D OFFSET`,
        offsetDays: this.offsetDays,
        timestamp: simulatedIso,
      };
    });
  }

  getRollingCandles(symbol, timeframe = '1D', exchange = 'NSE') {
    const sym = String(symbol || '').trim().toUpperCase();
    const idxMatch = SYNTHETIC_INDICES.find(
      (i) => i.id === sym || i.symbol === sym
    );
    const stockMatch = SYNTHETIC_STOCK_UNIVERSE.find((s) => s.symbol === sym);
    if (!idxMatch && !stockMatch) {
      return null;
    }

    const simulatedMs = this.getSimulatedTimestampMs();
    const basePrice = idxMatch ? idxMatch.value * 0.97 : stockMatch.price * 0.97;
    return generateDeterministicOhlcCandles({
      symbol: `ROLLING:${this.offsetDays}D:${sym}:${exchange}`,
      timeframe,
      anchorPrice: basePrice,
      anchorTimeMs: simulatedMs,
      seedPrefix: this.seed,
    });
  }
}

export const rollingSimulationEngine = new RollingSimulationEngine();
export default rollingSimulationEngine;
