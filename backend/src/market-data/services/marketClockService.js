import { getEnv } from '../../config/environment.js';

/**
 * Centralized Market Simulation Clock.
 * Single authoritative simulation timeline shared across stock, index, and rolling feeds.
 * Never spawns per-user timers; uses Asia/Kolkata display conventions and explicitly distinguishes
 * simulated session state from real exchange status.
 */

const VALID_SPEEDS = [1, 2, 5, 10];

class MarketClockService {
  constructor() {
    this.reset();
  }

  reset() {
    const env = getEnv();
    this.timezone = env.MARKET_TIMEZONE || 'Asia/Kolkata';
    this.sessionStartIst = '09:15';
    this.sessionEndIst = '15:30';
    this.paused = false;
    this.speed = 1;
    this.tickCount = 0;
    this.baseTimeMs = Date.now();
    this.simulationTimestampMs = this.baseTimeMs;
    this.startedAt = new Date(this.baseTimeMs).toISOString();
    this.lastTickAt = null;
  }

  getClockState() {
    return {
      timezone: this.timezone,
      sessionStartIst: this.sessionStartIst,
      sessionEndIst: this.sessionEndIst,
      paused: this.paused,
      speed: this.speed,
      tickCount: this.tickCount,
      marketStatus: this.paused ? 'PAUSED' : 'SIMULATED_OPEN',
      isRealExchangeStatus: false,
      simulationTimestamp: new Date(this.simulationTimestampMs).toISOString(),
      simulationTimestampMs: this.simulationTimestampMs,
      istDisplayTime: this.formatIstTime(this.simulationTimestampMs),
      startedAt: this.startedAt,
      lastTickAt: this.lastTickAt,
      sourceType: 'SYNTHETIC_SAMPLE',
      dataMode: 'SIMULATED',
    };
  }

  formatIstTime(timestampMs = Date.now()) {
    try {
      return new Intl.DateTimeFormat('en-IN', {
        timeZone: this.timezone,
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }).format(new Date(timestampMs));
    } catch {
      return new Date(timestampMs).toISOString();
    }
  }

  advanceTick(stepMs = null) {
    if (this.paused) {
      return this.getClockState();
    }
    const env = getEnv();
    const increment = Number.isFinite(stepMs)
      ? Math.max(500, stepMs)
      : (env.SIMULATION_INTERVAL_MS || 5000) * this.speed;

    this.tickCount += 1;
    this.simulationTimestampMs = Math.max(
      Date.now(),
      this.simulationTimestampMs + increment
    );
    this.lastTickAt = new Date(this.simulationTimestampMs).toISOString();
    return this.getClockState();
  }

  pause() {
    this.paused = true;
    return this.getClockState();
  }

  resume() {
    this.paused = false;
    return this.getClockState();
  }

  setSpeed(nextSpeed) {
    const numeric = Number(nextSpeed);
    if (!VALID_SPEEDS.includes(numeric)) {
      throw new Error(`Unsupported simulation speed "${nextSpeed}". Allowed: 1, 2, 5, 10.`);
    }
    this.speed = numeric;
    return this.getClockState();
  }

  configureSessionWindow({ sessionStartIst, sessionEndIst } = {}) {
    const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;
    if (sessionStartIst && timeRegex.test(sessionStartIst)) {
      this.sessionStartIst = sessionStartIst;
    }
    if (sessionEndIst && timeRegex.test(sessionEndIst)) {
      this.sessionEndIst = sessionEndIst;
    }
    return this.getClockState();
  }
}

export const marketClockService = new MarketClockService();
export default marketClockService;
