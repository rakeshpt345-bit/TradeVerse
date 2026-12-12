import apiClient, { isMockMode } from './apiClient.js';
import { MOCK_INDICES } from './mockData.js';
import { generateIdempotencyKey } from './orderService.js';

function cdfApprox(x) {
  const sign = x < 0 ? -1 : 1;
  const z = Math.abs(x);
  const t = 1 / (1 + 0.2316419 * z);
  const poly =
    t *
    (0.31938153 +
      t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  const p = 1 - (Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI)) * poly;
  return sign === 1 ? p : 1 - p;
}

const DEMO_UNDERLYINGS = [
  { id: 'NIFTY50', underlying: 'NIFTY50', displayName: 'NIFTY 50', exchange: 'NSE', lotSize: 75, strikeStep: 50 },
  { id: 'BANKNIFTY', underlying: 'BANKNIFTY', displayName: 'BANKNIFTY', exchange: 'NSE', lotSize: 30, strikeStep: 100 },
  { id: 'SENSEX', underlying: 'SENSEX', displayName: 'SENSEX', exchange: 'BSE', lotSize: 10, strikeStep: 100 },
];

const UNDERLYING_ALIASES = {
  NIFTY: 'NIFTY50',
  NIFTY50: 'NIFTY50',
  'NIFTY 50': 'NIFTY50',
  'NIFTY-50': 'NIFTY50',
  NIFTY_50: 'NIFTY50',
  NSEI: 'NIFTY50',
  BANKNIFTY: 'BANKNIFTY',
  'BANK NIFTY': 'BANKNIFTY',
  'BANK-NIFTY': 'BANKNIFTY',
  'NIFTY BANK': 'BANKNIFTY',
  'NIFTY-BANK': 'BANKNIFTY',
  NIFTYBANK: 'BANKNIFTY',
  BANK_NIFTY: 'BANKNIFTY',
  SENSEX: 'SENSEX',
  BSESENSEX: 'SENSEX',
  'BSE SENSEX': 'SENSEX',
  'BSE-SENSEX': 'SENSEX',
  SENSEX30: 'SENSEX',
};

export const KNOWN_OPTION_INDEX_UNDERLYINGS = ['NIFTY50', 'BANKNIFTY', 'SENSEX'];

/**
 * Resolves a route index identifier or alias to one of the known canonical option-enabled indices
 * synchronously without waiting on backend underlyings metadata.
 */
export function resolveKnownOptionIndexUnderlying(symbolOrId = '') {
  const clean = String(symbolOrId || '').trim().toUpperCase();
  if (!clean) return null;
  const canonical = UNDERLYING_ALIASES[clean] || clean;
  return KNOWN_OPTION_INDEX_UNDERLYINGS.includes(canonical) ? canonical : null;
}

/**
 * Checks whether a symbol or index identifier is explicitly configured
 * in the backend underlyings list. Prevents rendering fake chains for
 * unsupported equities.
 */
export function resolveOptionUnderlyingMatch(underlyings = [], symbolOrId = '') {
  const clean = String(symbolOrId || '').trim().toUpperCase();
  if (!clean || !Array.isArray(underlyings) || underlyings.length === 0) {
    return { supported: false, underlying: null, metadata: null };
  }
  const canonicalCandidate = UNDERLYING_ALIASES[clean] || clean;
  const match = underlyings.find((item) => {
    const code = String(item?.underlying || item?.id || '').trim().toUpperCase();
    return code === canonicalCandidate || code === clean;
  });
  if (!match) {
    return { supported: false, underlying: null, metadata: null };
  }
  const code = String(match.underlying || match.id).trim().toUpperCase();
  return { supported: true, underlying: code, metadata: match };
}

function buildDemoChain(underlying = 'NIFTY50', requestedExpiry) {
  const idx = MOCK_INDICES.find((i) => i.id === underlying) || MOCK_INDICES[0];
  const S = idx.value;
  const meta = DEMO_UNDERLYINGS.find((u) => u.id === underlying) || DEMO_UNDERLYINGS[0];
  const step = meta.strikeStep;
  const lotSize = meta.lotSize;
  const exchange = meta.exchange;
  const atm = Math.round(S / step) * step;
  const expiry = requestedExpiry || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const T = 7 / 365;
  const r = 0.065;
  const sigma = 0.16;

  const rows = [];
  for (let i = -5; i <= 5; i += 1) {
    const K = atm + i * step;
    const d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * Math.sqrt(T));
    const d2 = d1 - sigma * Math.sqrt(T);
    const pdf = Math.exp(-0.5 * d1 * d1) / Math.sqrt(2 * Math.PI);
    const cePrice = Math.max(0.5, S * cdfApprox(d1) - K * Math.exp(-r * T) * cdfApprox(d2));
    const pePrice = Math.max(0.5, K * Math.exp(-r * T) * cdfApprox(-d2) - S * cdfApprox(-d1));
    const gamma = Number((pdf / (S * sigma * Math.sqrt(T))).toFixed(5));
    const vega = Number(((S * pdf * Math.sqrt(T)) / 100).toFixed(2));
    const theta = Number(((-S * pdf * sigma) / (2 * Math.sqrt(T)) / 365).toFixed(2));

    rows.push({
      strikePrice: K,
      isATM: K === atm,
      ce: {
        contractSymbol: `${underlying}-${expiry.replace(/-/g, '')}-${K}-CE`,
        underlying,
        exchange,
        expiryDate: expiry,
        strikePrice: K,
        optionType: 'CE',
        lotSize,
        ltp: Number(cePrice.toFixed(2)),
        bid: Number((cePrice * 0.995).toFixed(2)),
        ask: Number((cePrice * 1.005).toFixed(2)),
        change: 0,
        changePercent: 0,
        iv: 16.0,
        openInterest: 45000,
        volume: 15000,
        delta: Number(cdfApprox(d1).toFixed(3)),
        gamma,
        theta,
        vega,
        moneyness: K === atm ? 'ATM' : S > K ? 'ITM' : 'OTM',
        isATM: K === atm,
      },
      pe: {
        contractSymbol: `${underlying}-${expiry.replace(/-/g, '')}-${K}-PE`,
        underlying,
        exchange,
        expiryDate: expiry,
        strikePrice: K,
        optionType: 'PE',
        lotSize,
        ltp: Number(pePrice.toFixed(2)),
        bid: Number((pePrice * 0.995).toFixed(2)),
        ask: Number((pePrice * 1.005).toFixed(2)),
        change: 0,
        changePercent: 0,
        iv: 16.5,
        openInterest: 42000,
        volume: 14000,
        delta: Number((cdfApprox(d1) - 1).toFixed(3)),
        gamma,
        theta,
        vega,
        moneyness: K === atm ? 'ATM' : S < K ? 'ITM' : 'OTM',
        isATM: K === atm,
      },
    });
  }

  return {
    underlying,
    displayName: meta.displayName,
    exchange,
    spotPrice: S,
    atmStrike: atm,
    lotSize,
    strikeStep: step,
    selectedExpiry: expiry,
    daysToExpiry: 7,
    expiries: [expiry],
    rows,
    source: 'SIMULATED',
    sourceType: 'SYNTHETIC_MODEL',
    simulationLabel: 'SYNTHETIC OPTIONS DATA — EDUCATIONAL SIMULATION ONLY',
  };
}

/**
 * Converts a user-edited desired remaining quantity into the canonical backend
 * total order quantity (`newTotalQuantity = existingFilledQuantity + desiredRemainingQuantity`),
 * preventing partial-fill quantity mismatches.
 */
export function buildModifyOptionOrderUpdates(
  order,
  { desiredRemainingQuantity, limitPrice, triggerPrice } = {}
) {
  const updates = {};
  const filledQty = Math.max(0, Math.floor(Number(order?.filledQuantity) || 0));
  const currentRemaining = Math.max(
    1,
    Math.floor(Number(order?.remainingQuantity ?? order?.quantity ?? 1))
  );

  if (
    desiredRemainingQuantity !== undefined &&
    desiredRemainingQuantity !== null &&
    String(desiredRemainingQuantity).trim() !== ''
  ) {
    const parsedRem = Math.floor(Number(desiredRemainingQuantity));
    if (!Number.isFinite(parsedRem) || parsedRem < 1) {
      throw new Error('Remaining quantity must be a positive whole number (at least 1).');
    }
    if (parsedRem !== currentRemaining) {
      updates.quantity = filledQty + parsedRem;
    }
  }

  if (limitPrice !== undefined && limitPrice !== null && String(limitPrice).trim() !== '') {
    const parsedLimit = Number(limitPrice);
    if (!Number.isFinite(parsedLimit) || parsedLimit <= 0) {
      throw new Error('Limit price must be a positive number.');
    }
    if (parsedLimit !== Number(order?.limitPrice)) {
      updates.limitPrice = parsedLimit;
    }
  }

  if (triggerPrice !== undefined && triggerPrice !== null && String(triggerPrice).trim() !== '') {
    const parsedTrigger = Number(triggerPrice);
    if (!Number.isFinite(parsedTrigger) || parsedTrigger <= 0) {
      throw new Error('Trigger price must be a positive number.');
    }
    if (parsedTrigger !== Number(order?.triggerPrice)) {
      updates.triggerPrice = parsedTrigger;
    }
  }

  return updates;
}

export const optionsService = {
  async getUnderlyings() {
    if (isMockMode()) {
      return {
        underlyings: DEMO_UNDERLYINGS,
        source: 'SIMULATED',
        sourceType: 'SYNTHETIC_MODEL',
      };
    }
    return apiClient.get('/options/underlyings');
  },

  async getExpiries(underlying = 'NIFTY50') {
    if (isMockMode()) {
      const expiry = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
      return {
        underlying,
        expiries: [expiry],
        source: 'SIMULATED',
        sourceType: 'SYNTHETIC_MODEL',
      };
    }
    return apiClient.get('/options/expiries', { params: { underlying } });
  },

  async getOptionsChain({ underlying = 'NIFTY50', expiry, replaySessionId } = {}) {
    if (isMockMode()) {
      return {
        chain: buildDemoChain(underlying, expiry),
        source: 'SIMULATED',
        sourceType: 'SYNTHETIC_MODEL',
      };
    }
    const params = { underlying };
    if (expiry) params.expiry = expiry;
    if (replaySessionId) params.replaySessionId = replaySessionId;
    return apiClient.get('/options/chain', { params });
  },

  async getContractQuote({
    contractSymbol,
    underlying = 'NIFTY50',
    expiryDate,
    strikePrice,
    optionType,
    replaySessionId,
  } = {}) {
    if (isMockMode()) {
      const chain = buildDemoChain(underlying, expiryDate);
      const row = chain.rows.find((r) =>
        contractSymbol
          ? r.ce.contractSymbol === contractSymbol || r.pe.contractSymbol === contractSymbol
          : r.strikePrice === Number(strikePrice)
      );
      const quote = row
        ? (contractSymbol?.endsWith('-PE') || optionType === 'PE' ? row.pe : row.ce)
        : null;
      return { quote, source: 'SIMULATED', sourceType: 'SYNTHETIC_MODEL' };
    }
    const params = {};
    if (contractSymbol) params.contractSymbol = contractSymbol;
    if (underlying) params.underlying = underlying;
    if (expiryDate) params.expiryDate = expiryDate;
    if (strikePrice !== undefined) params.strikePrice = strikePrice;
    if (optionType) params.optionType = optionType;
    if (replaySessionId) params.replaySessionId = replaySessionId;
    return apiClient.get('/options/quote', { params });
  },

  async getOptionsAccount({ status } = {}) {
    if (isMockMode()) {
      return {
        openPositions: [],
        closedPositions: [],
        positions: [],
        orders: [],
        pendingOrders: [],
        orderHistory: [],
        summary: { openCount: 0, closedCount: 0, unrealizedPnL: 0, realizedPnL: 0 },
        source: 'SIMULATED',
      };
    }
    const params = status ? { status } : undefined;
    return apiClient.get('/options/positions', params ? { params } : undefined);
  },

  async placeOptionOrder(payload) {
    const cleanPayload = {
      ...payload,
      idempotencyKey: payload?.idempotencyKey || generateIdempotencyKey(),
    };
    if (isMockMode()) {
      throw new Error('Options order execution requires Backend Mode (VITE_USE_MOCK_DATA=false).');
    }
    return apiClient.post('/options/orders', cleanPayload);
  },

  async modifyOptionOrder(orderId, updates) {
    if (isMockMode()) {
      throw new Error('Modifying option orders requires Backend Mode (VITE_USE_MOCK_DATA=false).');
    }
    return apiClient.patch(`/options/orders/${encodeURIComponent(orderId)}`, updates);
  },

  async cancelOptionOrder(orderId) {
    if (isMockMode()) {
      throw new Error('Options order cancellation requires Backend Mode.');
    }
    return apiClient.patch(`/options/orders/${encodeURIComponent(orderId)}/cancel`);
  },

  async exitOptionPosition(positionId, payload = {}) {
    const cleanPayload = {
      ...payload,
      idempotencyKey: payload?.idempotencyKey || generateIdempotencyKey(),
    };
    if (isMockMode()) {
      throw new Error('Closing option positions requires Backend Mode (VITE_USE_MOCK_DATA=false).');
    }
    return apiClient.post(`/options/positions/${encodeURIComponent(positionId)}/exit`, cleanPayload);
  },
};
