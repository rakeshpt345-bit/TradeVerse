import * as optionsExecutionService from '../market-data/execution/virtualOptionsService.js';
import {
  getCanonicalExpiries,
  getCanonicalOptionChain,
  getCanonicalOptionQuote,
  getCanonicalUnderlyings,
} from '../market-data/options/optionQuoteService.js';
import { normalizeOptionUnderlying } from '../market-data/options/optionSimulator.js';
import { getReplaySessionDetails } from '../market-data/replay/replaySessionService.js';
import {
  emitPrivateOptionsOrderUpdate,
  emitPrivateOptionsPositionUpdate,
} from '../sockets/market.socket.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

async function resolveReplaySpotOverride(user, replaySessionId, normalizedUnderlying) {
  if (!replaySessionId) {
    return { spotPriceOverride: null, referenceTimeMs: null };
  }
  if (!user?._id) {
    throw new ApiError(401, 'Authentication required for replay-linked options.', 'UNAUTHORIZED');
  }
  const replay = await getReplaySessionDetails(user._id, replaySessionId);
  if (replay.session.symbol === normalizedUnderlying && replay.currentCandle) {
    return {
      spotPriceOverride: replay.currentCandle.close,
      referenceTimeMs: replay.currentCandle.time * 1000,
    };
  }
  return { spotPriceOverride: null, referenceTimeMs: null };
}

function broadcastPrivateOptionAccountSync(userId, result) {
  if (!userId || !result) return;
  if (result.order) {
    emitPrivateOptionsOrderUpdate(userId, { order: result.order });
  }
  emitPrivateOptionsPositionUpdate(userId, {
    wallet: result.wallet,
    openPositions: result.openPositions,
    closedPositions: result.closedPositions,
    positions: result.positions,
    pendingOrders: result.pendingOrders,
    orderHistory: result.orderHistory,
    orders: result.orders,
    summary: result.summary,
  });
}

export const getUnderlyings = asyncHandler(async (_req, res) => {
  const underlyings = await getCanonicalUnderlyings();
  return res.status(200).json({
    underlyings,
    source: 'SIMULATED',
    sourceType: 'SYNTHETIC_MODEL',
    timestamp: new Date().toISOString(),
  });
});

export const getExpiries = asyncHandler(async (req, res) => {
  const normalized = normalizeOptionUnderlying(req.query.underlying || 'NIFTY50');
  if (!normalized) {
    throw new ApiError(
      400,
      `Options are available for NIFTY50, BANKNIFTY, and SENSEX only.`,
      'INVALID_UNDERLYING'
    );
  }
  const expiries = getCanonicalExpiries(normalized);
  return res.status(200).json({
    underlying: normalized,
    expiries,
    source: 'SIMULATED',
    sourceType: 'SYNTHETIC_MODEL',
    timestamp: new Date().toISOString(),
  });
});

export const getOptionsChain = asyncHandler(async (req, res) => {
  const { underlying = 'NIFTY50', expiry, replaySessionId } = req.query;
  const normalized = normalizeOptionUnderlying(underlying);
  if (!normalized) {
    throw new ApiError(
      400,
      `Options are available for NIFTY50, BANKNIFTY, and SENSEX only (received "${underlying}").`,
      'INVALID_UNDERLYING'
    );
  }

  const { spotPriceOverride, referenceTimeMs } = await resolveReplaySpotOverride(
    req.user,
    replaySessionId,
    normalized
  );

  const chain = await getCanonicalOptionChain({
    underlying: normalized,
    expiryDate: expiry || null,
    spotPriceOverride,
    referenceTimeMs,
  });

  return res.status(200).json({
    chain,
    source: 'SIMULATED',
    sourceType: 'SYNTHETIC_MODEL',
    timestamp: chain.timestamp,
  });
});

export const getContractQuote = asyncHandler(async (req, res) => {
  const {
    contractSymbol,
    underlying,
    expiry,
    expiryDate,
    strikePrice,
    optionType,
    replaySessionId,
  } = req.query;

  const targetUnderlying =
    underlying || (contractSymbol ? contractSymbol.split('-')[0] : 'NIFTY50');
  const normalized = normalizeOptionUnderlying(targetUnderlying);

  const { spotPriceOverride, referenceTimeMs } = normalized
    ? await resolveReplaySpotOverride(req.user, replaySessionId, normalized)
    : { spotPriceOverride: null, referenceTimeMs: null };

  const { chain, quote } = await getCanonicalOptionQuote({
    contractSymbol,
    underlying: targetUnderlying,
    expiryDate: expiryDate || expiry,
    strikePrice,
    optionType,
    spotPriceOverride,
    referenceTimeMs,
  });

  return res.status(200).json({
    quote,
    spotPrice: chain.spotPrice,
    source: 'SIMULATED',
    sourceType: 'SYNTHETIC_MODEL',
    timestamp: quote.timestamp,
  });
});

export const getOptionsAccount = asyncHandler(async (req, res) => {
  const statusFilter = req.query?.status || 'ALL';
  const state = await optionsExecutionService.getOptionsAccountState(req.user._id, {
    orderStatusFilter: statusFilter,
  });
  return res.status(200).json({
    ...state,
    timestamp: new Date().toISOString(),
  });
});

export const placeOrder = asyncHandler(async (req, res) => {
  const result = await optionsExecutionService.placeOptionOrder(req.user._id, req.body);
  broadcastPrivateOptionAccountSync(req.user._id.toString(), result);
  return res.status(201).json({
    ...result,
    timestamp: new Date().toISOString(),
  });
});

export const modifyOrder = asyncHandler(async (req, res) => {
  const result = await optionsExecutionService.modifyOptionOrder(
    req.user._id,
    req.params.id,
    req.body
  );
  broadcastPrivateOptionAccountSync(req.user._id.toString(), result);
  return res.status(200).json({
    ...result,
    timestamp: new Date().toISOString(),
  });
});

export const cancelOrder = asyncHandler(async (req, res) => {
  const result = await optionsExecutionService.cancelOptionOrder(
    req.user._id,
    req.params.id
  );
  broadcastPrivateOptionAccountSync(req.user._id.toString(), result);
  return res.status(200).json({
    ...result,
    timestamp: new Date().toISOString(),
  });
});

export const exitPosition = asyncHandler(async (req, res) => {
  const result = await optionsExecutionService.exitOptionPosition(
    req.user._id,
    req.params.id,
    req.body
  );
  broadcastPrivateOptionAccountSync(req.user._id.toString(), result);
  return res.status(201).json({
    ...result,
    timestamp: new Date().toISOString(),
  });
});
