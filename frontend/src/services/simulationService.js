import apiClient, { isMockMode } from './apiClient.js';
import { MOCK_INDICES, MOCK_STOCKS } from './mockData.js';
import { generateIdempotencyKey } from './orderService.js';

export const simulationService = {
  async getClock() {
    if (isMockMode()) {
      return {
        clock: {
          timezone: 'Asia/Kolkata',
          sessionStartIst: '09:15',
          sessionEndIst: '15:30',
          paused: false,
          speed: 1,
          tickCount: 0,
          marketStatus: 'SIMULATED_OPEN',
          isRealExchangeStatus: false,
          simulationTimestamp: new Date().toISOString(),
          sourceType: 'SYNTHETIC_SAMPLE',
          dataMode: 'SIMULATED',
        },
      };
    }
    return apiClient.get('/market/clock');
  },

  async pauseClock() {
    return apiClient.post('/market/clock/pause');
  },

  async resumeClock() {
    return apiClient.post('/market/clock/resume');
  },

  async setClockSpeed(speed) {
    return apiClient.post('/market/clock/speed', { speed });
  },

  async getEligibility() {
    if (isMockMode()) {
      return {
        eligibility: {
          allowed: false,
          activeMode: 'SIMULATED',
          sourceType: 'SYNTHETIC_SAMPLE',
          exchangeDataEnabled: false,
          licenseStatus: 'not_approved',
          simulationOffsetDays: 30,
          notice: 'Educational synthetic sample mode active.',
        },
      };
    }
    return apiClient.get('/market/eligibility');
  },

  // Historical Replay APIs
  async listReplaySessions() {
    if (isMockMode()) {
      return { presets: [], sessions: [] };
    }
    return apiClient.get('/replay/sessions');
  },

  async createReplaySession(payload) {
    return apiClient.post('/replay/sessions', payload);
  },

  async getReplaySession(sessionId) {
    return apiClient.get(`/replay/sessions/${encodeURIComponent(sessionId)}`);
  },

  async controlReplay(sessionId, action, body = {}) {
    return apiClient.post(
      `/replay/sessions/${encodeURIComponent(sessionId)}/${action}`,
      body
    );
  },

  async placeReplayOrder(sessionId, orderPayload) {
    return apiClient.post(`/replay/sessions/${encodeURIComponent(sessionId)}/orders`, {
      ...orderPayload,
      idempotencyKey: orderPayload?.idempotencyKey || generateIdempotencyKey(),
    });
  },

  async cancelReplayOrder(sessionId, orderId) {
    return apiClient.patch(
      `/replay/sessions/${encodeURIComponent(sessionId)}/orders/${encodeURIComponent(
        orderId
      )}/cancel`
    );
  },

  // Rolling 30-Day-Offset Simulation APIs
  async getRollingQuotes(params = {}) {
    if (isMockMode()) {
      const offsetMs = 30 * 86400000;
      const now = Date.now();
      return {
        rolling: {
          mode: 'ROLLING_OFFSET_SIMULATION',
          offsetDays: 30,
          paused: false,
          referenceTimestamp: new Date(now).toISOString(),
          simulatedTimestamp: new Date(now - offsetMs).toISOString(),
          sourceType: 'SYNTHETIC_SAMPLE',
          simulationLabel: 'SYNTHETIC 30-DAY OFFSET TIMELINE',
          disclaimer: 'Educational synthetic timeline preview.',
        },
        indices: MOCK_INDICES,
        quotes: MOCK_STOCKS.map((s) => ({
          symbol: s.symbol,
          name: s.name,
          sector: s.sector,
          exchange: 'NSE',
          price: Number((s.price * 0.97).toFixed(2)),
          change: 0,
          changePercent: 0,
          offsetDays: 30,
        })),
      };
    }
    return apiClient.get('/rolling/quotes', { params });
  },

  async getRollingCandles(symbol, timeframe = '1D', exchange = 'NSE') {
    return apiClient.get(`/rolling/candles/${encodeURIComponent(symbol)}`, {
      params: { timeframe, exchange },
    });
  },

  async pauseRolling() {
    return apiClient.post('/rolling/pause');
  },

  async resumeRolling() {
    return apiClient.post('/rolling/resume');
  },

  async stepRolling() {
    return apiClient.post('/rolling/step');
  },
};
