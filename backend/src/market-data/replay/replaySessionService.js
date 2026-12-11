import mongoose from 'mongoose';
import ReplayOrder from '../../models/ReplayOrder.js';
import ReplaySession from '../../models/ReplaySession.js';
import { ApiError } from '../../utils/ApiError.js';
import {
  calculateProfitLoss,
  calculateWeightedAverage,
} from '../../utils/calculations.js';
import { multiplyPaise, rupeesToPaise } from '../../utils/money.js';
import {
  generateFullReplayTape,
  REPLAY_PRESETS,
  resolveReplayInstrument,
  sliceVisibleReplayCandles,
} from './replayEngine.js';

const REPLAY_INITIAL_BALANCE_PAISE = 100000000; // ₹10,00,000

async function getOwnedSessionOrThrow(userId, sessionId, mongoSession = null) {
  if (!mongoose.Types.ObjectId.isValid(sessionId)) {
    throw new ApiError(400, 'Invalid replay session identifier.', 'INVALID_REPLAY_ID');
  }
  const query = ReplaySession.findById(sessionId);
  if (mongoSession) query.session(mongoSession);
  const doc = await query;
  if (!doc) {
    throw new ApiError(404, 'Replay session not found.', 'REPLAY_SESSION_NOT_FOUND');
  }
  if (doc.userId.toString() !== userId.toString()) {
    throw new ApiError(
      403,
      'You do not have permission to access this replay session.',
      'FORBIDDEN'
    );
  }
  return doc;
}

function buildPublicReplayPayload(sessionDoc, ordersDocs = []) {
  const fullTape = generateFullReplayTape(sessionDoc);
  const visibleCandles = sliceVisibleReplayCandles(fullTape, sessionDoc.currentIndex);
  const currentCandle = visibleCandles[visibleCandles.length - 1];

  return {
    session: sessionDoc.toSafeSummary(currentCandle),
    candles: visibleCandles,
    currentCandle,
    orders: ordersDocs.map((o) => o.toFrontendObject()),
    futureCandlesExposed: false,
    source: 'SIMULATED',
    sourceType: 'SYNTHETIC_SAMPLE',
  };
}

async function applyReplayBuyExecution(sessionDoc, { symbol, exchange, quantity, execPricePaise }) {
  const existingPos = sessionDoc.positions.find(
    (p) => p.symbol === symbol && p.exchange === exchange
  );

  if (existingPos) {
    const avg = calculateWeightedAverage({
      existingQuantity: existingPos.quantity,
      existingCostBasisPaise: existingPos.totalCostBasisPaise,
      addedQuantity: quantity,
      addedPricePaise: execPricePaise,
      addedChargesPaise: 0,
    });
    existingPos.quantity = avg.totalQuantity;
    existingPos.totalCostBasisPaise = avg.totalCostBasisPaise;
    existingPos.averageBuyPricePaise = avg.averageBuyPricePaise;
  } else {
    const totalCostBasisPaise = multiplyPaise(execPricePaise, quantity);
    sessionDoc.positions.push({
      symbol,
      exchange,
      quantity,
      averageBuyPricePaise: execPricePaise,
      totalCostBasisPaise,
    });
  }
}

async function applyReplaySellExecution(sessionDoc, { symbol, exchange, quantity, execPricePaise }) {
  const idx = sessionDoc.positions.findIndex(
    (p) => p.symbol === symbol && p.exchange === exchange
  );
  if (idx < 0) {
    throw new ApiError(422, 'No replay position held to sell.', 'INSUFFICIENT_SHARES');
  }
  const pos = sessionDoc.positions[idx];
  const pnl = calculateProfitLoss({
    holdingQuantity: pos.quantity,
    holdingCostBasisPaise: pos.totalCostBasisPaise,
    holdingAveragePricePaise: pos.averageBuyPricePaise,
    sellQuantity: quantity,
    sellPricePaise: execPricePaise,
    chargesPaise: 0,
  });

  if (pnl.remainingQuantity === 0) {
    sessionDoc.positions.splice(idx, 1);
  } else {
    pos.quantity = pnl.remainingQuantity;
    pos.totalCostBasisPaise = pnl.remainingCostBasisPaise;
    pos.averageBuyPricePaise = pnl.remainingAveragePricePaise;
  }

  sessionDoc.realizedPnLPaise += pnl.realizedPnLPaise;
  sessionDoc.availableBalancePaise += pnl.netProceedsPaise;
  return pnl.realizedPnLPaise;
}

async function evaluateReplayLimitOrdersAtCursor(sessionDoc, currentCandle, mongoSession) {
  const currentPricePaise = rupeesToPaise(currentCandle.close);
  const currentTs = new Date(currentCandle.time * 1000);
  const pendingOrders = await ReplayOrder.find({
    replaySessionId: sessionDoc._id,
    status: 'PENDING',
  }).session(mongoSession);

  for (const order of pendingOrders) {
    const limitPaise = order.limitPricePaise;
    if (order.side === 'BUY' && currentPricePaise <= limitPaise) {
      const execValuePaise = multiplyPaise(currentPricePaise, order.quantity);
      const releaseUnused = Math.max(0, order.reservedAmountPaise - execValuePaise);
      sessionDoc.reservedBalancePaise = Math.max(
        0,
        sessionDoc.reservedBalancePaise - order.reservedAmountPaise
      );
      sessionDoc.availableBalancePaise += releaseUnused;

      await applyReplayBuyExecution(sessionDoc, {
        symbol: order.symbol,
        exchange: order.exchange,
        quantity: order.quantity,
        execPricePaise: currentPricePaise,
      });

      order.status = 'EXECUTED';
      order.executionPricePaise = currentPricePaise;
      order.totalValuePaise = execValuePaise;
      order.reservedAmountPaise = 0;
      order.executedAtCandleIndex = sessionDoc.currentIndex;
      order.executedAtTimestamp = currentTs;
      await order.save({ session: mongoSession });
    } else if (order.side === 'SELL' && currentPricePaise >= limitPaise) {
      const realized = await applyReplaySellExecution(sessionDoc, {
        symbol: order.symbol,
        exchange: order.exchange,
        quantity: order.quantity,
        execPricePaise: currentPricePaise,
      });

      order.status = 'EXECUTED';
      order.executionPricePaise = currentPricePaise;
      order.totalValuePaise = multiplyPaise(currentPricePaise, order.quantity);
      order.realizedPnLPaise = realized;
      order.executedAtCandleIndex = sessionDoc.currentIndex;
      order.executedAtTimestamp = currentTs;
      await order.save({ session: mongoSession });
    }
  }
}

export async function listReplayPresetsAndSessions(userId) {
  const sessions = await ReplaySession.find({ userId }).sort({ createdAt: -1 }).limit(30);
  return {
    presets: REPLAY_PRESETS,
    sessions: sessions.map((doc) => {
      const fullTape = generateFullReplayTape(doc);
      const currentCandle = fullTape[Math.min(doc.currentIndex, fullTape.length - 1)];
      return doc.toSafeSummary(currentCandle);
    }),
  };
}

export async function createReplaySession(userId, input = {}) {
  const instrument = resolveReplayInstrument(input.symbol || 'RELIANCE', input.exchange || 'NSE');
  if (!instrument) {
    throw new ApiError(
      404,
      `Instrument "${input.symbol}" was not found for replay.`,
      'STOCK_NOT_FOUND'
    );
  }

  const totalCandles = Math.max(20, Math.min(120, Number(input.totalCandles) || 60));
  const seed =
    String(input.seed || '').trim() ||
    `replay:${instrument.symbol}:${instrument.exchange}:${Date.now().toString(36)}`;

  const doc = await ReplaySession.create({
    userId,
    title: String(input.title || `${instrument.symbol} (${instrument.exchange}) Replay`).trim(),
    symbol: instrument.symbol,
    exchange: instrument.exchange,
    instrumentKind: instrument.instrumentKind,
    timeframe: input.timeframe || '5m',
    seed,
    anchorPriceRupees: instrument.anchorPrice,
    anchorTimeMs: input.anchorTimeMs || Date.now() - 24 * 60 * 60 * 1000,
    totalCandles,
    currentIndex: 0,
    speed: [1, 2, 5, 10].includes(Number(input.speed)) ? Number(input.speed) : 1,
    status: 'READY',
    initialBalancePaise: REPLAY_INITIAL_BALANCE_PAISE,
    availableBalancePaise: REPLAY_INITIAL_BALANCE_PAISE,
    reservedBalancePaise: 0,
    realizedPnLPaise: 0,
    positions: [],
  });

  return buildPublicReplayPayload(doc, []);
}

export async function getReplaySessionDetails(userId, sessionId) {
  const doc = await getOwnedSessionOrThrow(userId, sessionId);
  const orders = await ReplayOrder.find({ replaySessionId: doc._id }).sort({ createdAt: -1 });
  return buildPublicReplayPayload(doc, orders);
}

export async function updateReplayPlayback(userId, sessionId, action, payload = {}) {
  const session = await mongoose.startSession();
  try {
    let result = null;
    await session.withTransaction(async () => {
      const doc = await getOwnedSessionOrThrow(userId, sessionId, session);

      if (action === 'PLAY' || action === 'RESUME') {
        if (doc.currentIndex >= doc.totalCandles - 1) {
          doc.status = 'COMPLETED';
        } else {
          doc.status = 'PLAYING';
        }
      } else if (action === 'PAUSE') {
        if (doc.status !== 'COMPLETED') {
          doc.status = 'PAUSED';
        }
      } else if (action === 'SPEED') {
        const nextSpeed = Number(payload.speed);
        if (![1, 2, 5, 10].includes(nextSpeed)) {
          throw new ApiError(400, 'Replay speed must be 1, 2, 5, or 10.', 'INVALID_SPEED');
        }
        doc.speed = nextSpeed;
      } else if (action === 'SEEK') {
        const idx = Math.floor(Number(payload.index));
        if (!Number.isFinite(idx) || idx < 0 || idx >= doc.totalCandles) {
          throw new ApiError(400, 'Invalid replay timeline index.', 'INVALID_INDEX');
        }
        doc.currentIndex = idx;
        doc.status = idx >= doc.totalCandles - 1 ? 'COMPLETED' : 'PAUSED';
        const fullTape = generateFullReplayTape(doc);
        await evaluateReplayLimitOrdersAtCursor(doc, fullTape[doc.currentIndex], session);
      } else if (action === 'STEP') {
        if (doc.status === 'PAUSED') {
          // Explicit step while paused advances exactly 1 candle cleanly
        }
        if (doc.currentIndex < doc.totalCandles - 1) {
          doc.currentIndex += 1;
          const fullTape = generateFullReplayTape(doc);
          await evaluateReplayLimitOrdersAtCursor(doc, fullTape[doc.currentIndex], session);
        }
        if (doc.currentIndex >= doc.totalCandles - 1) {
          doc.status = 'COMPLETED';
        }
      } else if (action === 'RESTART') {
        doc.currentIndex = 0;
        doc.status = 'READY';
        doc.availableBalancePaise = doc.initialBalancePaise;
        doc.reservedBalancePaise = 0;
        doc.realizedPnLPaise = 0;
        doc.positions = [];
        await ReplayOrder.deleteMany({ replaySessionId: doc._id }).session(session);
      }

      await doc.save({ session });
      const orders = await ReplayOrder.find({ replaySessionId: doc._id })
        .sort({ createdAt: -1 })
        .session(session);
      result = buildPublicReplayPayload(doc, orders);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

export async function placeReplayOrder(userId, sessionId, orderInput) {
  const quantity = Math.floor(Number(orderInput.quantity));
  const side = String(orderInput.side || '').trim().toUpperCase();
  const orderType = String(orderInput.orderType || 'MARKET').trim().toUpperCase();
  const limitPricePaise =
    orderType === 'LIMIT' ? rupeesToPaise(orderInput.limitPrice) : null;
  const idempotencyKey = orderInput.idempotencyKey
    ? String(orderInput.idempotencyKey).trim()
    : null;

  const mongoSession = await mongoose.startSession();
  try {
    let responsePayload = null;
    await mongoSession.withTransaction(async () => {
      const doc = await getOwnedSessionOrThrow(userId, sessionId, mongoSession);

      if (idempotencyKey) {
        const dup = await ReplayOrder.findOne({
          replaySessionId: doc._id,
          userId,
          idempotencyKey,
        }).session(mongoSession);
        if (dup) {
          if (dup.status === 'REJECTED') {
            throw new ApiError(422, dup.rejectionReason || 'Replay order rejected.', 'REPLAY_ORDER_REJECTED');
          }
          const orders = await ReplayOrder.find({ replaySessionId: doc._id })
            .sort({ createdAt: -1 })
            .session(mongoSession);
          responsePayload = {
            order: dup.toFrontendObject(),
            ...buildPublicReplayPayload(doc, orders),
          };
          return;
        }
      }

      // CRITICAL: Inspect ONLY current candle at currentIndex — NEVER access future bars
      const fullTape = generateFullReplayTape(doc);
      const visible = sliceVisibleReplayCandles(fullTape, doc.currentIndex);
      const currentCandle = visible[visible.length - 1];
      const currentPricePaise = rupeesToPaise(currentCandle.close);
      const currentTs = new Date(currentCandle.time * 1000);

      let createdOrder;

      if (side === 'BUY') {
        const shouldExecuteNow =
          orderType === 'MARKET' || currentPricePaise <= limitPricePaise;

        if (shouldExecuteNow) {
          const execPricePaise =
            orderType === 'LIMIT'
              ? Math.min(currentPricePaise, limitPricePaise)
              : currentPricePaise;
          const totalValuePaise = multiplyPaise(execPricePaise, quantity);

          if (doc.availableBalancePaise < totalValuePaise) {
            throw new ApiError(
              422,
              'Insufficient isolated replay balance for this buy order.',
              'INSUFFICIENT_BALANCE'
            );
          }

          doc.availableBalancePaise -= totalValuePaise;
          await applyReplayBuyExecution(doc, {
            symbol: doc.symbol,
            exchange: doc.exchange,
            quantity,
            execPricePaise,
          });

          const [savedOrder] = await ReplayOrder.create(
            [
              {
                replaySessionId: doc._id,
                userId,
                symbol: doc.symbol,
                exchange: doc.exchange,
                side: 'BUY',
                orderType,
                quantity,
                limitPricePaise,
                executionPricePaise: execPricePaise,
                totalValuePaise,
                status: 'EXECUTED',
                executedAtCandleIndex: doc.currentIndex,
                executedAtTimestamp: currentTs,
                idempotencyKey,
              },
            ],
            { session: mongoSession }
          );
          createdOrder = savedOrder;
        } else {
          const reservePaise = multiplyPaise(limitPricePaise, quantity);
          if (doc.availableBalancePaise < reservePaise) {
            throw new ApiError(
              422,
              'Insufficient isolated replay balance to reserve buy limit order.',
              'INSUFFICIENT_BALANCE'
            );
          }
          doc.availableBalancePaise -= reservePaise;
          doc.reservedBalancePaise += reservePaise;

          const [savedOrder] = await ReplayOrder.create(
            [
              {
                replaySessionId: doc._id,
                userId,
                symbol: doc.symbol,
                exchange: doc.exchange,
                side: 'BUY',
                orderType: 'LIMIT',
                quantity,
                limitPricePaise,
                reservedAmountPaise: reservePaise,
                status: 'PENDING',
                idempotencyKey,
              },
            ],
            { session: mongoSession }
          );
          createdOrder = savedOrder;
        }
      } else {
        // SELL in replay
        const heldPos = doc.positions.find(
          (p) => p.symbol === doc.symbol && p.exchange === doc.exchange
        );
        const pendingSellQtyDocs = await ReplayOrder.find({
          replaySessionId: doc._id,
          side: 'SELL',
          status: 'PENDING',
        }).session(mongoSession);
        const pendingSellQty = pendingSellQtyDocs.reduce((sum, o) => sum + o.quantity, 0);
        const availableShares = (heldPos?.quantity || 0) - pendingSellQty;

        if (availableShares < quantity) {
          throw new ApiError(
            422,
            `Insufficient replay shares available. Available: ${Math.max(0, availableShares)}.`,
            'INSUFFICIENT_SHARES'
          );
        }

        const shouldExecuteNow =
          orderType === 'MARKET' || currentPricePaise >= limitPricePaise;

        if (shouldExecuteNow) {
          const execPricePaise =
            orderType === 'LIMIT'
              ? Math.max(currentPricePaise, limitPricePaise)
              : currentPricePaise;
          const realizedPnLPaise = await applyReplaySellExecution(doc, {
            symbol: doc.symbol,
            exchange: doc.exchange,
            quantity,
            execPricePaise,
          });
          const [savedOrder] = await ReplayOrder.create(
            [
              {
                replaySessionId: doc._id,
                userId,
                symbol: doc.symbol,
                exchange: doc.exchange,
                side: 'SELL',
                orderType,
                quantity,
                limitPricePaise,
                executionPricePaise: execPricePaise,
                totalValuePaise: multiplyPaise(execPricePaise, quantity),
                realizedPnLPaise,
                status: 'EXECUTED',
                executedAtCandleIndex: doc.currentIndex,
                executedAtTimestamp: currentTs,
                idempotencyKey,
              },
            ],
            { session: mongoSession }
          );
          createdOrder = savedOrder;
        } else {
          const [savedOrder] = await ReplayOrder.create(
            [
              {
                replaySessionId: doc._id,
                userId,
                symbol: doc.symbol,
                exchange: doc.exchange,
                side: 'SELL',
                orderType: 'LIMIT',
                quantity,
                limitPricePaise,
                status: 'PENDING',
                idempotencyKey,
              },
            ],
            { session: mongoSession }
          );
          createdOrder = savedOrder;
        }
      }

      await doc.save({ session: mongoSession });
      const orders = await ReplayOrder.find({ replaySessionId: doc._id })
        .sort({ createdAt: -1 })
        .session(mongoSession);

      responsePayload = {
        order: createdOrder.toFrontendObject(),
        ...buildPublicReplayPayload(doc, orders),
      };
    });

    return responsePayload;
  } finally {
    await mongoSession.endSession();
  }
}

export async function cancelReplayOrder(userId, sessionId, orderId) {
  const mongoSession = await mongoose.startSession();
  try {
    let responsePayload = null;
    await mongoSession.withTransaction(async () => {
      const doc = await getOwnedSessionOrThrow(userId, sessionId, mongoSession);
      const order = await ReplayOrder.findOne({
        _id: orderId,
        replaySessionId: doc._id,
      }).session(mongoSession);

      if (!order) {
        throw new ApiError(404, 'Replay order not found.', 'ORDER_NOT_FOUND');
      }
      if (order.status !== 'PENDING') {
        throw new ApiError(422, 'Only pending replay orders can be cancelled.', 'ORDER_NOT_PENDING');
      }

      if (order.side === 'BUY' && order.reservedAmountPaise > 0) {
        if (doc.reservedBalancePaise < order.reservedAmountPaise) {
          throw new ApiError(409, 'Replay reserved balance mismatch.', 'RESERVATION_MISMATCH');
        }
        doc.reservedBalancePaise -= order.reservedAmountPaise;
        doc.availableBalancePaise += order.reservedAmountPaise;
      }

      order.status = 'CANCELLED';
      await order.save({ session: mongoSession });
      await doc.save({ session: mongoSession });

      const orders = await ReplayOrder.find({ replaySessionId: doc._id })
        .sort({ createdAt: -1 })
        .session(mongoSession);
      responsePayload = {
        order: order.toFrontendObject(),
        ...buildPublicReplayPayload(doc, orders),
      };
    });
    return responsePayload;
  } finally {
    await mongoSession.endSession();
  }
}
