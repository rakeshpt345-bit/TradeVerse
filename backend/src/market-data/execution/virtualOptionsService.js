import mongoose from 'mongoose';
import { getEnv } from '../../config/environment.js';
import OptionOrder, { ACTIVE_OPTION_ORDER_STATUSES } from '../../models/OptionOrder.js';
import OptionPosition from '../../models/OptionPosition.js';
import Transaction from '../../models/Transaction.js';
import Wallet from '../../models/Wallet.js';
import { syncWalletInvestedAmount } from '../../services/wallet.service.js';
import { ApiError } from '../../utils/ApiError.js';
import {
  calculateProfitLoss,
  calculateWeightedAverage,
} from '../../utils/calculations.js';
import {
  calculateVirtualChargesPaise,
  multiplyPaise,
  rupeesToPaise,
} from '../../utils/money.js';
import {
  assertFreshOptionQuote,
  getCanonicalOptionQuote,
} from '../options/optionQuoteService.js';
import {
  normalizeOptionUnderlying,
  OPTIONS_UNDERLYING_CONFIG,
} from '../options/optionSimulator.js';

const VALID_TRANSITIONS = {
  PENDING: ['TRIGGERED', 'PARTIALLY_FILLED', 'FILLED', 'CANCELLED', 'REJECTED', 'EXPIRED'],
  TRIGGERED: ['PARTIALLY_FILLED', 'FILLED', 'CANCELLED', 'EXPIRED'],
  PARTIALLY_FILLED: ['PARTIALLY_FILLED', 'FILLED', 'CANCELLED', 'EXPIRED'],
  FILLED: [],
  EXECUTED: [],
  CANCELLED: [],
  REJECTED: [],
  EXPIRED: [],
};

export function assertValidOptionTransition(fromStatus, toStatus) {
  const allowed = VALID_TRANSITIONS[fromStatus] || [];
  if (!allowed.includes(toStatus)) {
    throw new ApiError(
      409,
      `Invalid option order state transition from ${fromStatus} to ${toStatus}.`,
      'INVALID_ORDER_TRANSITION'
    );
  }
}

function resolveExchangeForUnderlying(underlying) {
  return OPTIONS_UNDERLYING_CONFIG[underlying]?.exchange || (underlying === 'SENSEX' ? 'BSE' : 'NSE');
}

function resolveQuantityAndLots(cfg, input) {
  const rawQty = input.quantity !== undefined && input.quantity !== null ? Number(input.quantity) : null;
  const rawLots = input.lots !== undefined && input.lots !== null ? Number(input.lots) : null;

  if (rawQty !== null) {
    if (!Number.isInteger(rawQty) || rawQty < 1 || rawQty > 50000) {
      throw new ApiError(400, 'Order quantity must be a positive whole number (1 to 50,000).', 'INVALID_QUANTITY');
    }
    return {
      quantity: rawQty,
      lots: Number((rawQty / cfg.lotSize).toFixed(2)),
    };
  }

  if (rawLots !== null) {
    if (!Number.isInteger(rawLots) || rawLots < 1 || rawLots > 500) {
      throw new ApiError(400, 'Lots must be a positive whole number (1 to 500).', 'INVALID_LOTS');
    }
    return {
      quantity: rawLots * cfg.lotSize,
      lots: rawLots,
    };
  }

  throw new ApiError(400, 'Specify a valid positive quantity or lots count.', 'INVALID_QUANTITY');
}

export async function getOptionsAccountState(userId, { orderStatusFilter = 'ALL' } = {}) {
  const orderFilter = { userId };
  if (orderStatusFilter === 'PENDING') {
    orderFilter.status = { $in: ACTIVE_OPTION_ORDER_STATUSES };
  } else if (orderStatusFilter === 'HISTORY') {
    orderFilter.status = { $in: ['FILLED', 'EXECUTED', 'CANCELLED', 'REJECTED', 'EXPIRED'] };
  }

  const [positionsDocs, ordersDocs, walletDoc] = await Promise.all([
    OptionPosition.find({ userId }).sort({ updatedAt: -1 }),
    OptionOrder.find(orderFilter).sort({ createdAt: -1 }).limit(200),
    Wallet.findOne({ userId }),
  ]);

  const quoteCache = new Map();
  const getQuoteForPos = async (pos) => {
    const key = pos.contractSymbol;
    if (!quoteCache.has(key)) {
      try {
        const { quote } = await getCanonicalOptionQuote({
          contractSymbol: pos.contractSymbol,
          underlying: pos.underlying,
          expiryDate: pos.expiryDate,
          strikePrice: pos.strikePrice,
          optionType: pos.optionType,
        });
        quoteCache.set(key, quote);
      } catch {
        quoteCache.set(key, null);
      }
    }
    return quoteCache.get(key);
  };

  const positions = [];
  for (const pos of positionsDocs) {
    const liveQuote = pos.quantity > 0 ? await getQuoteForPos(pos) : null;
    positions.push(pos.toFrontendObject(liveQuote));
  }

  const openPositions = positions.filter((p) => p.status === 'OPEN');
  const closedPositions = positions.filter((p) => p.status === 'CLOSED');
  const allFormattedOrders = ordersDocs.map((o) => o.toFrontendObject());
  const pendingOrders = allFormattedOrders.filter((o) =>
    ACTIVE_OPTION_ORDER_STATUSES.includes(o.status)
  );
  const orderHistory = allFormattedOrders.filter(
    (o) => !ACTIVE_OPTION_ORDER_STATUSES.includes(o.status)
  );

  const unrealizedPnL = Number(
    openPositions.reduce((sum, p) => sum + p.unrealizedPnL, 0).toFixed(2)
  );
  const realizedPnL = Number(
    positions.reduce((sum, p) => sum + p.realizedPnL, 0).toFixed(2)
  );
  const totalPnL = Number((unrealizedPnL + realizedPnL).toFixed(2));
  const currentMarketValue = Number(
    openPositions.reduce((sum, p) => sum + p.currentMarketValue, 0).toFixed(2)
  );
  const investedAmount = Number(
    openPositions.reduce((sum, p) => sum + p.invested, 0).toFixed(2)
  );

  return {
    wallet: walletDoc ? walletDoc.toFrontendObject() : null,
    openPositions,
    closedPositions,
    positions,
    orders: allFormattedOrders,
    pendingOrders,
    orderHistory,
    summary: {
      openCount: openPositions.length,
      closedCount: closedPositions.length,
      pendingOrdersCount: pendingOrders.length,
      investedAmount,
      currentMarketValue,
      unrealizedPnL,
      realizedPnL,
      totalPnL,
    },
    source: 'SIMULATED',
    sourceType: 'SYNTHETIC_MODEL',
  };
}

async function applyBuyOptionPositionUpdate({
  userId,
  quote,
  quantity,
  execPricePaise,
  chargesPaise,
  session,
}) {
  const existing = await OptionPosition.findOne({
    userId,
    contractSymbol: quote.contractSymbol,
  }).session(session);

  if (existing) {
    const avg = calculateWeightedAverage({
      existingQuantity: existing.quantity,
      existingCostBasisPaise: existing.totalCostBasisPaise,
      addedQuantity: quantity,
      addedPricePaise: execPricePaise,
      addedChargesPaise: chargesPaise,
    });
    existing.totalBoughtQuantity = (existing.totalBoughtQuantity || existing.quantity) + quantity;
    existing.quantity = avg.totalQuantity;
    existing.totalCostBasisPaise = avg.totalCostBasisPaise;
    existing.averageBuyPricePaise = avg.averageBuyPricePaise;
    existing.status = 'OPEN';
    await existing.save({ session });
  } else {
    const totalCostBasisPaise = multiplyPaise(execPricePaise, quantity) + chargesPaise;
    const avgPricePaise = Math.round(totalCostBasisPaise / quantity);
    await OptionPosition.create(
      [
        {
          userId,
          underlying: quote.underlying,
          exchange: quote.exchange || resolveExchangeForUnderlying(quote.underlying),
          contractSymbol: quote.contractSymbol,
          expiryDate: quote.expiryDate,
          strikePrice: quote.strikePrice,
          optionType: quote.optionType,
          lotSize: quote.lotSize,
          totalBoughtQuantity: quantity,
          quantity,
          reservedQuantity: 0,
          averageBuyPricePaise: avgPricePaise,
          totalCostBasisPaise,
          realizedPnLPaise: 0,
          status: 'OPEN',
        },
      ],
      { session }
    );
  }

  await syncWalletInvestedAmount(userId, session);
}

async function applySellCloseOptionPositionUpdate({
  userId,
  posDoc,
  quantity,
  execPricePaise,
  chargesPaise,
  session,
  releaseReserved = 0,
}) {
  const pnl = calculateProfitLoss({
    holdingQuantity: posDoc.quantity,
    holdingCostBasisPaise: posDoc.totalCostBasisPaise,
    holdingAveragePricePaise: posDoc.averageBuyPricePaise,
    sellQuantity: quantity,
    sellPricePaise: execPricePaise,
    chargesPaise,
  });

  posDoc.quantity = pnl.remainingQuantity;
  posDoc.totalCostBasisPaise = pnl.remainingCostBasisPaise;
  posDoc.averageBuyPricePaise = pnl.remainingAveragePricePaise;
  posDoc.reservedQuantity = Math.max(0, posDoc.reservedQuantity - releaseReserved);
  posDoc.realizedPnLPaise += pnl.realizedPnLPaise;
  posDoc.status = pnl.remainingQuantity === 0 ? 'CLOSED' : 'OPEN';
  await posDoc.save({ session });

  await syncWalletInvestedAmount(userId, session);
  return pnl;
}

async function recordRejectedOptionOrder({
  userId,
  normalized,
  exchange,
  quote,
  cfg,
  side,
  orderType,
  lots,
  quantity,
  optionType,
  limitPricePaise,
  triggerPricePaise,
  idempotencyKey,
  reason,
}) {
  if (!idempotencyKey) return;
  try {
    await OptionOrder.create({
      userId,
      underlying: normalized,
      exchange,
      contractSymbol: quote.contractSymbol,
      expiryDate: quote.expiryDate,
      strikePrice: quote.strikePrice,
      optionType,
      side,
      orderType,
      lots,
      lotSize: cfg.lotSize,
      quantity,
      filledQuantity: 0,
      remainingQuantity: quantity,
      limitPricePaise,
      triggerPricePaise,
      status: 'REJECTED',
      rejectionReason: reason,
      idempotencyKey,
    });
  } catch {
    // Ignore duplicate key races on rejection log
  }
}

function validateOrderParameters(orderType, side, limitPricePaise, triggerPricePaise) {
  if (side === 'BUY' && (orderType === 'STOP_LOSS' || orderType === 'STOP_LIMIT' || orderType === 'TARGET')) {
    throw new ApiError(
      400,
      `${orderType} orders are exit protections reserved for existing long positions (SELL side).`,
      'INVALID_ORDER_SIDE'
    );
  }
  if (orderType === 'LIMIT' && (!limitPricePaise || limitPricePaise <= 0)) {
    throw new ApiError(400, 'A positive limitPrice is required for LIMIT orders.', 'INVALID_LIMIT_PRICE');
  }
  if ((orderType === 'STOP_LOSS' || orderType === 'TARGET') && (!triggerPricePaise || triggerPricePaise <= 0)) {
    throw new ApiError(
      400,
      `A positive triggerPrice is required for ${orderType} orders.`,
      'INVALID_TRIGGER_PRICE'
    );
  }
  if (orderType === 'STOP_LIMIT') {
    if (!triggerPricePaise || triggerPricePaise <= 0) {
      throw new ApiError(400, 'A positive triggerPrice is required for STOP_LIMIT orders.', 'INVALID_TRIGGER_PRICE');
    }
    if (!limitPricePaise || limitPricePaise <= 0) {
      throw new ApiError(400, 'A positive limitPrice is required for STOP_LIMIT orders.', 'INVALID_LIMIT_PRICE');
    }
  }
}

export async function placeOptionOrder(userId, input) {
  const normalized = normalizeOptionUnderlying(input.underlying);
  if (!normalized) {
    throw new ApiError(
      400,
      'Options underlying must be NIFTY50, BANKNIFTY, or SENSEX.',
      'INVALID_UNDERLYING'
    );
  }

  const cfg = OPTIONS_UNDERLYING_CONFIG[normalized];
  const exchange = cfg.exchange;
  const side = String(input.side).trim().toUpperCase();
  const orderType = String(input.orderType || 'MARKET').trim().toUpperCase();
  const optionType = String(input.optionType).trim().toUpperCase();
  const { quantity, lots } = resolveQuantityAndLots(cfg, input);

  const limitPricePaise =
    input.limitPrice !== undefined && input.limitPrice !== null
      ? rupeesToPaise(input.limitPrice)
      : null;
  const triggerPricePaise =
    input.triggerPrice !== undefined && input.triggerPrice !== null
      ? rupeesToPaise(input.triggerPrice)
      : null;

  validateOrderParameters(orderType, side, limitPricePaise, triggerPricePaise);

  const idempotencyKey = input.idempotencyKey
    ? String(input.idempotencyKey).trim()
    : null;
  const chargesBps = getEnv().VIRTUAL_TRADING_CHARGES_BPS;

  if (idempotencyKey) {
    const existingOrder = await OptionOrder.findOne({ userId, idempotencyKey });
    if (existingOrder) {
      if (existingOrder.status === 'REJECTED') {
        throw new ApiError(
          422,
          existingOrder.rejectionReason || 'Option order rejected.',
          'OPTION_ORDER_REJECTED',
          { order: existingOrder.toFrontendObject() }
        );
      }
      const state = await getOptionsAccountState(userId);
      return { order: existingOrder.toFrontendObject(), ...state };
    }
  }

  // Canonical single-source quote lookup + freshness verification
  const { quote } = await getCanonicalOptionQuote({
    contractSymbol: input.contractSymbol,
    underlying: normalized,
    expiryDate: input.expiryDate,
    strikePrice: input.strikePrice,
    optionType,
  });
  assertFreshOptionQuote(quote);

  const mongoSession = await mongoose.startSession();
  let createdOrder = null;

  try {
    await mongoSession.withTransaction(async () => {
      if (idempotencyKey) {
        const dup = await OptionOrder.findOne({ userId, idempotencyKey }).session(mongoSession);
        if (dup) {
          createdOrder = dup;
          return;
        }
      }

      const now = new Date();
      const askPaise = rupeesToPaise(quote.ask);
      const bidPaise = rupeesToPaise(quote.bid);

      if (side === 'BUY') {
        // BUY evaluates strictly against executable ASK
        const canExecuteNow = orderType === 'MARKET' || askPaise <= limitPricePaise;
        if (canExecuteNow) {
          const execPricePaise =
            orderType === 'LIMIT' ? Math.min(askPaise, limitPricePaise) : askPaise;
          const orderValuePaise = multiplyPaise(execPricePaise, quantity);
          const chargesPaise = calculateVirtualChargesPaise(orderValuePaise, chargesBps);
          const totalDebitPaise = orderValuePaise + chargesPaise;

          const updatedWallet = await Wallet.findOneAndUpdate(
            { userId, availableBalancePaise: { $gte: totalDebitPaise } },
            { $inc: { availableBalancePaise: -totalDebitPaise } },
            { new: true, session: mongoSession }
          );
          if (!updatedWallet) {
            throw new ApiError(
              422,
              'Insufficient virtual wallet balance for this option buy order.',
              'INSUFFICIENT_BALANCE'
            );
          }

          await applyBuyOptionPositionUpdate({
            userId,
            quote,
            lots,
            quantity,
            execPricePaise,
            chargesPaise,
            session: mongoSession,
          });

          const [saved] = await OptionOrder.create(
            [
              {
                userId,
                underlying: normalized,
                exchange,
                contractSymbol: quote.contractSymbol,
                expiryDate: quote.expiryDate,
                strikePrice: quote.strikePrice,
                optionType,
                side: 'BUY',
                orderType,
                lots,
                lotSize: cfg.lotSize,
                quantity,
                filledQuantity: quantity,
                remainingQuantity: 0,
                limitPricePaise,
                executionPricePaise: execPricePaise,
                totalValuePaise: orderValuePaise,
                chargesPaise,
                status: 'FILLED',
                executedAt: now,
                idempotencyKey,
              },
            ],
            { session: mongoSession }
          );
          createdOrder = saved;

          await Transaction.create(
            [
              {
                userId,
                orderId: saved._id,
                type: 'OPTION_BUY',
                symbol: quote.contractSymbol,
                exchange,
                quantity,
                pricePaise: execPricePaise,
                totalAmountPaise: totalDebitPaise,
                chargesPaise,
                realizedPnLPaise: 0,
                description: `Synthetic BUY ${quantity} qty (${lots} lots) ${quote.contractSymbol} @ ₹${quote.ask} ask`,
              },
            ],
            { session: mongoSession }
          );
        } else {
          // LIMIT BUY while ask > limitPrice: reserve funds atomically
          const maxOrderValuePaise = multiplyPaise(limitPricePaise, quantity);
          const maxChargesPaise = calculateVirtualChargesPaise(maxOrderValuePaise, chargesBps);
          const reserveTotalPaise = maxOrderValuePaise + maxChargesPaise;

          const updatedWallet = await Wallet.findOneAndUpdate(
            { userId, availableBalancePaise: { $gte: reserveTotalPaise } },
            {
              $inc: {
                availableBalancePaise: -reserveTotalPaise,
                reservedBalancePaise: reserveTotalPaise,
              },
            },
            { new: true, session: mongoSession }
          );
          if (!updatedWallet) {
            throw new ApiError(
              422,
              'Insufficient virtual wallet balance to reserve this buy limit option order.',
              'INSUFFICIENT_BALANCE'
            );
          }

          const [saved] = await OptionOrder.create(
            [
              {
                userId,
                underlying: normalized,
                exchange,
                contractSymbol: quote.contractSymbol,
                expiryDate: quote.expiryDate,
                strikePrice: quote.strikePrice,
                optionType,
                side: 'BUY',
                orderType: 'LIMIT',
                lots,
                lotSize: cfg.lotSize,
                quantity,
                filledQuantity: 0,
                remainingQuantity: quantity,
                limitPricePaise,
                reservedAmountPaise: reserveTotalPaise,
                status: 'PENDING',
                idempotencyKey,
              },
            ],
            { session: mongoSession }
          );
          createdOrder = saved;
        }
      } else {
        // SELL: Exit long option position ONLY (naked short selling blocked; reserves quantity atomically)
        const reservedPos = await OptionPosition.findOneAndUpdate(
          {
            userId,
            contractSymbol: quote.contractSymbol,
            $expr: {
              $gte: [{ $subtract: ['$quantity', '$reservedQuantity'] }, quantity],
            },
          },
          { $inc: { reservedQuantity: quantity } },
          { new: true, session: mongoSession }
        );

        if (!reservedPos) {
          throw new ApiError(
            422,
            'Insufficient available long option quantity (naked short selling is disabled and reserved exit quantities cannot be double-sold).',
            'NO_SHORT_OPTIONS_ALLOWED'
          );
        }

        // Determine immediate trigger / execution strictly using executable BID
        let shouldExecuteNow = false;
        let nextStatus = 'PENDING';
        let triggeredAt = null;
        let triggeredBidPaise = null;

        if (orderType === 'MARKET') {
          shouldExecuteNow = true;
        } else if (orderType === 'LIMIT') {
          shouldExecuteNow = bidPaise >= limitPricePaise;
        } else if (orderType === 'TARGET') {
          if (bidPaise >= triggerPricePaise) {
            shouldExecuteNow = true;
            triggeredAt = now;
            triggeredBidPaise = bidPaise;
          }
        } else if (orderType === 'STOP_LOSS') {
          if (bidPaise <= triggerPricePaise) {
            shouldExecuteNow = true;
            triggeredAt = now;
            triggeredBidPaise = bidPaise;
          }
        } else if (orderType === 'STOP_LIMIT') {
          if (bidPaise <= triggerPricePaise) {
            triggeredAt = now;
            triggeredBidPaise = bidPaise;
            if (bidPaise >= limitPricePaise) {
              shouldExecuteNow = true;
            } else {
              // Triggered on stop breach, waiting in TRIGGERED until bid >= limitPrice
              nextStatus = 'TRIGGERED';
            }
          }
        }

        if (shouldExecuteNow) {
          const execPricePaise = bidPaise;
          const grossValuePaise = multiplyPaise(execPricePaise, quantity);
          const chargesPaise = calculateVirtualChargesPaise(grossValuePaise, chargesBps);

          const pnl = await applySellCloseOptionPositionUpdate({
            userId,
            posDoc: reservedPos,
            quantity,
            execPricePaise,
            chargesPaise,
            session: mongoSession,
            releaseReserved: quantity,
          });

          await Wallet.updateOne(
            { userId },
            {
              $inc: {
                availableBalancePaise: pnl.netProceedsPaise,
                realizedPnLPaise: pnl.realizedPnLPaise,
              },
            },
            { session: mongoSession }
          );

          const [saved] = await OptionOrder.create(
            [
              {
                userId,
                underlying: normalized,
                exchange,
                contractSymbol: quote.contractSymbol,
                expiryDate: quote.expiryDate,
                strikePrice: quote.strikePrice,
                optionType,
                side: 'SELL',
                orderType,
                lots,
                lotSize: cfg.lotSize,
                quantity,
                filledQuantity: quantity,
                remainingQuantity: 0,
                limitPricePaise,
                triggerPricePaise,
                triggeredAt,
                triggeredBidPaise,
                executionPricePaise: execPricePaise,
                totalValuePaise: grossValuePaise,
                chargesPaise,
                realizedPnLPaise: pnl.realizedPnLPaise,
                status: 'FILLED',
                executedAt: now,
                idempotencyKey,
              },
            ],
            { session: mongoSession }
          );
          createdOrder = saved;

          await Transaction.create(
            [
              {
                userId,
                orderId: saved._id,
                type: 'OPTION_SELL',
                symbol: quote.contractSymbol,
                exchange,
                quantity,
                pricePaise: execPricePaise,
                totalAmountPaise: pnl.netProceedsPaise,
                chargesPaise,
                realizedPnLPaise: pnl.realizedPnLPaise,
                description: `Synthetic CLOSE (${orderType}) ${quantity} qty ${quote.contractSymbol} @ ₹${quote.bid} bid`,
              },
            ],
            { session: mongoSession }
          );
        } else {
          // Keep reservedQuantity active on OptionPosition while PENDING or TRIGGERED
          const [saved] = await OptionOrder.create(
            [
              {
                userId,
                underlying: normalized,
                exchange,
                contractSymbol: quote.contractSymbol,
                expiryDate: quote.expiryDate,
                strikePrice: quote.strikePrice,
                optionType,
                side: 'SELL',
                orderType,
                lots,
                lotSize: cfg.lotSize,
                quantity,
                filledQuantity: 0,
                remainingQuantity: quantity,
                limitPricePaise,
                triggerPricePaise,
                triggeredAt,
                triggeredBidPaise,
                reservedQuantity: quantity,
                status: nextStatus,
                idempotencyKey,
              },
            ],
            { session: mongoSession }
          );
          createdOrder = saved;
        }
      }
    });

    const state = await getOptionsAccountState(userId);
    return {
      order: createdOrder.toFrontendObject(),
      ...state,
    };
  } catch (err) {
    if (err instanceof ApiError && err.statusCode === 422) {
      await recordRejectedOptionOrder({
        userId,
        normalized,
        exchange,
        quote,
        cfg,
        side,
        orderType,
        lots,
        quantity,
        optionType,
        limitPricePaise,
        triggerPricePaise,
        idempotencyKey,
        reason: err.message,
      });
    }
    throw err;
  } finally {
    await mongoSession.endSession();
  }
}

/**
 * Independently enforces execution eligibility against the canonical quote
 * before any financial, position, order, or ledger mutation occurs.
 */
function assertOptionOrderExecutionEligibility(order, { askPaise, bidPaise }) {
  if (order.orderType === 'MARKET') {
    return;
  }

  if (order.side === 'BUY' && order.orderType === 'LIMIT') {
    if (askPaise > order.limitPricePaise) {
      throw new ApiError(
        409,
        `BUY LIMIT condition not met: Ask ₹${(askPaise / 100).toFixed(2)} exceeds limit ₹${(
          order.limitPricePaise / 100
        ).toFixed(2)}.`,
        'EXECUTION_CONDITION_NOT_MET'
      );
    }
    return;
  }

  if (order.side === 'SELL' && order.orderType === 'LIMIT') {
    if (bidPaise < order.limitPricePaise) {
      throw new ApiError(
        409,
        `SELL LIMIT condition not met: Bid ₹${(bidPaise / 100).toFixed(2)} is below limit ₹${(
          order.limitPricePaise / 100
        ).toFixed(2)}.`,
        'EXECUTION_CONDITION_NOT_MET'
      );
    }
    return;
  }

  if (order.side === 'SELL' && order.orderType === 'STOP_LOSS') {
    const alreadyTriggered =
      order.status === 'TRIGGERED' ||
      (order.status === 'PARTIALLY_FILLED' && Boolean(order.triggeredAt)) ||
      Boolean(order.triggeredAt);

    if (!alreadyTriggered && bidPaise > order.triggerPricePaise) {
      throw new ApiError(
        409,
        `SELL STOP_LOSS condition not met: Bid ₹${(bidPaise / 100).toFixed(2)} is above stop trigger ₹${(
          order.triggerPricePaise / 100
        ).toFixed(2)}.`,
        'EXECUTION_CONDITION_NOT_MET'
      );
    }
    return;
  }

  if (order.side === 'SELL' && order.orderType === 'TARGET') {
    if (bidPaise < order.triggerPricePaise) {
      throw new ApiError(
        409,
        `SELL TARGET condition not met: Bid ₹${(bidPaise / 100).toFixed(2)} has not reached target ₹${(
          order.triggerPricePaise / 100
        ).toFixed(2)}.`,
        'EXECUTION_CONDITION_NOT_MET'
      );
    }
    return;
  }

  if (order.side === 'SELL' && order.orderType === 'STOP_LIMIT') {
    const isTriggered =
      order.status === 'TRIGGERED' ||
      (order.status === 'PARTIALLY_FILLED' && Boolean(order.triggeredAt));
    if (!isTriggered) {
      throw new ApiError(
        409,
        'SELL STOP_LIMIT order has not reached its stop trigger yet.',
        'EXECUTION_CONDITION_NOT_MET'
      );
    }
    if (bidPaise < order.limitPricePaise) {
      throw new ApiError(
        409,
        `SELL STOP_LIMIT condition not met: Bid ₹${(bidPaise / 100).toFixed(2)} is below limit ₹${(
          order.limitPricePaise / 100
        ).toFixed(2)}.`,
        'EXECUTION_CONDITION_NOT_MET'
      );
    }
    return;
  }

  throw new ApiError(
    409,
    `Option order (${order.side} ${order.orderType}) is not eligible for execution.`,
    'EXECUTION_CONDITION_NOT_MET'
  );
}

/**
 * Executes a partial or full fill on an active PENDING, TRIGGERED, or PARTIALLY_FILLED option order.
 * Supports multi-tranche partial fills and exact weighted-average order execution accounting.
 */
export async function executeOptionOrderFill(orderId, { fillQuantity = null, quoteOverride = null } = {}) {
  const existing = await OptionOrder.findById(orderId);
  if (!existing) {
    throw new ApiError(404, 'Option order not found.', 'ORDER_NOT_FOUND');
  }
  if (!ACTIVE_OPTION_ORDER_STATUSES.includes(existing.status)) {
    throw new ApiError(422, `Order ${orderId} is not active (${existing.status}).`, 'ORDER_NOT_ACTIVE');
  }

  let quote = quoteOverride;
  if (!quote) {
    const resolved = await getCanonicalOptionQuote({
      contractSymbol: existing.contractSymbol,
      underlying: existing.underlying,
      expiryDate: existing.expiryDate,
      strikePrice: existing.strikePrice,
      optionType: existing.optionType,
    });
    quote = resolved.quote;
  }
  assertFreshOptionQuote(quote);

  const chargesBps = getEnv().VIRTUAL_TRADING_CHARGES_BPS;
  const mongoSession = await mongoose.startSession();
  let updatedOrder = null;

  try {
    await mongoSession.withTransaction(async () => {
      const order = await OptionOrder.findOne({
        _id: orderId,
        status: { $in: ACTIVE_OPTION_ORDER_STATUSES },
      }).session(mongoSession);

      if (!order) {
        throw new ApiError(409, 'Order state changed concurrently.', 'ORDER_RACE_CONFLICT');
      }

      const openRemaining =
        order.remainingQuantity > 0 ? order.remainingQuantity : order.quantity - order.filledQuantity;
      const fillQty =
        fillQuantity !== null && fillQuantity !== undefined
          ? Math.floor(Number(fillQuantity))
          : openRemaining;

      if (!Number.isInteger(fillQty) || fillQty < 1 || fillQty > openRemaining) {
        throw new ApiError(400, 'Invalid fill quantity for option order.', 'INVALID_FILL_QUANTITY');
      }

      const nextFilledQty = order.filledQuantity + fillQty;
      const nextRemainingQty = order.quantity - nextFilledQty;
      const nextStatus = nextRemainingQty === 0 ? 'FILLED' : 'PARTIALLY_FILLED';
      assertValidOptionTransition(order.status, nextStatus);

      const askPaise = rupeesToPaise(quote.ask);
      const bidPaise = rupeesToPaise(quote.bid);
      assertOptionOrderExecutionEligibility(order, { askPaise, bidPaise });

      const now = new Date();
      const prevStatus = order.status;
      const prevFilled = order.filledQuantity;
      const prevRemaining = order.remainingQuantity;

      if (order.side === 'BUY') {
        const execPricePaise =
          order.orderType === 'LIMIT' ? Math.min(askPaise, order.limitPricePaise) : askPaise;
        const fillValuePaise = multiplyPaise(execPricePaise, fillQty);
        const fillChargesPaise = calculateVirtualChargesPaise(fillValuePaise, chargesBps);
        const actualDebitPaise = fillValuePaise + fillChargesPaise;

        const maxSliceReservePaise =
          nextRemainingQty === 0
            ? order.reservedAmountPaise
            : Math.min(
                order.reservedAmountPaise,
                multiplyPaise(order.limitPricePaise, fillQty) +
                  calculateVirtualChargesPaise(multiplyPaise(order.limitPricePaise, fillQty), chargesBps)
              );

        const unusedReleasePaise = maxSliceReservePaise - actualDebitPaise;
        if (unusedReleasePaise < 0) {
          throw new ApiError(422, 'Execution exceeded reserved funds.', 'EXECUTION_OVER_RESERVED');
        }

        const walletUpdate = await Wallet.findOneAndUpdate(
          {
            userId: order.userId,
            reservedBalancePaise: { $gte: maxSliceReservePaise },
          },
          {
            $inc: {
              reservedBalancePaise: -maxSliceReservePaise,
              availableBalancePaise: unusedReleasePaise,
            },
          },
          { new: true, session: mongoSession }
        );
        if (!walletUpdate) {
          throw new ApiError(409, 'Failed to release wallet reservation for order fill.', 'RESERVATION_ERROR');
        }

        await applyBuyOptionPositionUpdate({
          userId: order.userId,
          quote,
          quantity: fillQty,
          execPricePaise,
          chargesPaise: fillChargesPaise,
          session: mongoSession,
        });

        const totalFilledVal = order.totalValuePaise + fillValuePaise;
        const committedOrder = await OptionOrder.findOneAndUpdate(
          {
            _id: order._id,
            status: prevStatus,
            filledQuantity: prevFilled,
            remainingQuantity: prevRemaining,
          },
          {
            $set: {
              filledQuantity: nextFilledQty,
              remainingQuantity: nextRemainingQty,
              reservedAmountPaise: Math.max(0, order.reservedAmountPaise - maxSliceReservePaise),
              totalValuePaise: totalFilledVal,
              chargesPaise: order.chargesPaise + fillChargesPaise,
              executionPricePaise: Math.round(totalFilledVal / nextFilledQty),
              status: nextStatus,
              executedAt: now,
            },
          },
          { new: true, session: mongoSession }
        );
        if (!committedOrder) {
          throw new ApiError(409, 'Order was modified or filled concurrently.', 'ORDER_RACE_CONFLICT');
        }

        await Transaction.create(
          [
            {
              userId: order.userId,
              orderId: order._id,
              type: 'OPTION_BUY',
              symbol: order.contractSymbol,
              exchange: order.exchange || resolveExchangeForUnderlying(order.underlying),
              quantity: fillQty,
              pricePaise: execPricePaise,
              totalAmountPaise: actualDebitPaise,
              chargesPaise: fillChargesPaise,
              realizedPnLPaise: 0,
              description: `${nextStatus} BUY ${fillQty} qty ${order.contractSymbol} @ ₹${(execPricePaise / 100).toFixed(2)}`,
            },
          ],
          { session: mongoSession }
        );

        updatedOrder = committedOrder;
      } else {
        const execPricePaise = bidPaise;
        const grossValuePaise = multiplyPaise(execPricePaise, fillQty);
        const fillChargesPaise = calculateVirtualChargesPaise(grossValuePaise, chargesBps);

        const posDoc = await OptionPosition.findOne({
          userId: order.userId,
          contractSymbol: order.contractSymbol,
          quantity: { $gte: fillQty },
        }).session(mongoSession);

        if (!posDoc) {
          throw new ApiError(422, 'Insufficient position quantity during sell fill.', 'INSUFFICIENT_OPTION_CONTRACTS');
        }

        const pnl = await applySellCloseOptionPositionUpdate({
          userId: order.userId,
          posDoc,
          quantity: fillQty,
          execPricePaise,
          chargesPaise: fillChargesPaise,
          session: mongoSession,
          releaseReserved: Math.min(order.reservedQuantity, fillQty),
        });

        await Wallet.updateOne(
          { userId: order.userId },
          {
            $inc: {
              availableBalancePaise: pnl.netProceedsPaise,
              realizedPnLPaise: pnl.realizedPnLPaise,
            },
          },
          { session: mongoSession }
        );

        const totalFilledVal = order.totalValuePaise + grossValuePaise;
        const triggerUpdates =
          !order.triggeredAt &&
          (order.orderType === 'STOP_LOSS' || order.orderType === 'TARGET')
            ? { triggeredAt: now, triggeredBidPaise: bidPaise }
            : {};

        const committedOrder = await OptionOrder.findOneAndUpdate(
          {
            _id: order._id,
            status: prevStatus,
            filledQuantity: prevFilled,
            remainingQuantity: prevRemaining,
          },
          {
            $set: {
              ...triggerUpdates,
              filledQuantity: nextFilledQty,
              remainingQuantity: nextRemainingQty,
              reservedQuantity: Math.max(0, order.reservedQuantity - fillQty),
              totalValuePaise: totalFilledVal,
              chargesPaise: order.chargesPaise + fillChargesPaise,
              realizedPnLPaise: order.realizedPnLPaise + pnl.realizedPnLPaise,
              executionPricePaise: Math.round(totalFilledVal / nextFilledQty),
              status: nextStatus,
              executedAt: now,
            },
          },
          { new: true, session: mongoSession }
        );
        if (!committedOrder) {
          throw new ApiError(409, 'Order was modified or filled concurrently.', 'ORDER_RACE_CONFLICT');
        }

        await Transaction.create(
          [
            {
              userId: order.userId,
              orderId: order._id,
              type: 'OPTION_SELL',
              symbol: order.contractSymbol,
              exchange: order.exchange || resolveExchangeForUnderlying(order.underlying),
              quantity: fillQty,
              pricePaise: execPricePaise,
              totalAmountPaise: pnl.netProceedsPaise,
              chargesPaise: fillChargesPaise,
              realizedPnLPaise: pnl.realizedPnLPaise,
              description: `${nextStatus} SELL ${fillQty} qty ${order.contractSymbol} @ ₹${(execPricePaise / 100).toFixed(2)}`,
            },
          ],
          { session: mongoSession }
        );

        updatedOrder = committedOrder;
      }
    });

    const state = await getOptionsAccountState(updatedOrder.userId);
    return {
      order: updatedOrder.toFrontendObject(),
      ...state,
    };
  } finally {
    await mongoSession.endSession();
  }
}

export async function modifyOptionOrder(userId, orderId, updates = {}) {
  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw new ApiError(400, 'Invalid option order ID.', 'INVALID_ORDER_ID');
  }

  const mongoSession = await mongoose.startSession();
  let modifiedOrder = null;

  try {
    await mongoSession.withTransaction(async () => {
      const order = await OptionOrder.findById(orderId).session(mongoSession);
      if (!order) {
        throw new ApiError(404, 'Option order not found.', 'ORDER_NOT_FOUND');
      }
      if (order.userId.toString() !== userId.toString()) {
        throw new ApiError(403, 'You do not have permission to modify this option order.', 'FORBIDDEN');
      }
      if (!ACTIVE_OPTION_ORDER_STATUSES.includes(order.status)) {
        throw new ApiError(422, `Cannot modify option order in ${order.status} state.`, 'ORDER_NOT_MODIFIABLE');
      }

      const nextLimitPaise =
        updates.limitPrice !== undefined && updates.limitPrice !== null
          ? rupeesToPaise(updates.limitPrice)
          : order.limitPricePaise;
      const nextTriggerPaise =
        updates.triggerPrice !== undefined && updates.triggerPrice !== null
          ? rupeesToPaise(updates.triggerPrice)
          : order.triggerPricePaise;
      const nextQuantity =
        updates.quantity !== undefined && updates.quantity !== null
          ? Math.floor(Number(updates.quantity))
          : order.quantity;

      if (!Number.isInteger(nextQuantity) || nextQuantity <= order.filledQuantity || nextQuantity < 1) {
        throw new ApiError(
          400,
          `New quantity must exceed already-filled quantity (${order.filledQuantity}).`,
          'INVALID_QUANTITY'
        );
      }

      validateOrderParameters(order.orderType, order.side, nextLimitPaise, nextTriggerPaise);

      const newRemaining = nextQuantity - order.filledQuantity;
      const chargesBps = getEnv().VIRTUAL_TRADING_CHARGES_BPS;

      if (order.side === 'BUY') {
        const newReserveTotal =
          multiplyPaise(nextLimitPaise, newRemaining) +
          calculateVirtualChargesPaise(multiplyPaise(nextLimitPaise, newRemaining), chargesBps);
        const reserveDelta = newReserveTotal - order.reservedAmountPaise;

        if (reserveDelta > 0) {
          const debited = await Wallet.findOneAndUpdate(
            { userId, availableBalancePaise: { $gte: reserveDelta } },
            {
              $inc: {
                availableBalancePaise: -reserveDelta,
                reservedBalancePaise: reserveDelta,
              },
            },
            { new: true, session: mongoSession }
          );
          if (!debited) {
            throw new ApiError(422, 'Insufficient available balance for order modification.', 'INSUFFICIENT_BALANCE');
          }
        } else if (reserveDelta < 0) {
          const refund = Math.abs(reserveDelta);
          const refunded = await Wallet.findOneAndUpdate(
            { userId, reservedBalancePaise: { $gte: refund } },
            {
              $inc: {
                reservedBalancePaise: -refund,
                availableBalancePaise: refund,
              },
            },
            { new: true, session: mongoSession }
          );
          if (!refunded) {
            throw new ApiError(409, 'Failed to adjust reserved wallet funds.', 'RESERVATION_MISMATCH');
          }
        }
        order.reservedAmountPaise = newReserveTotal;
      } else {
        const reserveDelta = newRemaining - order.reservedQuantity;
        if (reserveDelta > 0) {
          const locked = await OptionPosition.findOneAndUpdate(
            {
              userId,
              contractSymbol: order.contractSymbol,
              $expr: {
                $gte: [{ $subtract: ['$quantity', '$reservedQuantity'] }, reserveDelta],
              },
            },
            { $inc: { reservedQuantity: reserveDelta } },
            { new: true, session: mongoSession }
          );
          if (!locked) {
            throw new ApiError(
              422,
              'Insufficient unreserved option contracts for quantity increase.',
              'INSUFFICIENT_OPTION_CONTRACTS'
            );
          }
        } else if (reserveDelta < 0) {
          const releaseQty = Math.abs(reserveDelta);
          const released = await OptionPosition.findOneAndUpdate(
            {
              userId,
              contractSymbol: order.contractSymbol,
              reservedQuantity: { $gte: releaseQty },
            },
            { $inc: { reservedQuantity: -releaseQty } },
            { new: true, session: mongoSession }
          );
          if (!released) {
            throw new ApiError(
              409,
              'Failed to release reserved option contracts during order modification.',
              'RESERVATION_MISMATCH'
            );
          }
        }
        order.reservedQuantity = newRemaining;
      }

      order.quantity = nextQuantity;
      order.remainingQuantity = newRemaining;
      order.lots = Number((nextQuantity / Math.max(1, order.lotSize)).toFixed(2));
      order.limitPricePaise = nextLimitPaise;
      order.triggerPricePaise = nextTriggerPaise;
      order.modifiedAt = new Date();
      await order.save({ session: mongoSession });
      modifiedOrder = order;
    });

    // After atomic commit, check if modified prices now immediately satisfy executable market quote
    await matchPendingOptionLimitOrders({ targetOrderId: modifiedOrder._id.toString() });

    const latestOrderDoc = await OptionOrder.findById(modifiedOrder._id);
    const state = await getOptionsAccountState(userId);
    return {
      order: latestOrderDoc.toFrontendObject(),
      ...state,
    };
  } finally {
    await mongoSession.endSession();
  }
}

export async function cancelOptionOrder(userId, orderId) {
  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw new ApiError(400, 'Invalid option order ID.', 'INVALID_ORDER_ID');
  }

  const mongoSession = await mongoose.startSession();
  let cancelledOrder = null;

  try {
    await mongoSession.withTransaction(async () => {
      const lockedOrder = await OptionOrder.findOneAndUpdate(
        {
          _id: orderId,
          userId,
          status: { $in: ACTIVE_OPTION_ORDER_STATUSES },
        },
        { $set: { status: 'CANCELLED' } },
        { new: true, session: mongoSession }
      );

      if (!lockedOrder) {
        const existing = await OptionOrder.findById(orderId).session(mongoSession);
        if (!existing) {
          throw new ApiError(404, 'Option order not found.', 'ORDER_NOT_FOUND');
        }
        if (existing.userId.toString() !== userId.toString()) {
          throw new ApiError(403, 'You do not have permission to cancel this option order.', 'FORBIDDEN');
        }
        throw new ApiError(
          422,
          `Option order in state ${existing.status} cannot be cancelled.`,
          'ORDER_NOT_PENDING'
        );
      }

      if (lockedOrder.side === 'BUY' && lockedOrder.reservedAmountPaise > 0) {
        const releasedWallet = await Wallet.findOneAndUpdate(
          {
            userId,
            reservedBalancePaise: { $gte: lockedOrder.reservedAmountPaise },
          },
          {
            $inc: {
              reservedBalancePaise: -lockedOrder.reservedAmountPaise,
              availableBalancePaise: lockedOrder.reservedAmountPaise,
            },
          },
          { new: true, session: mongoSession }
        );
        if (!releasedWallet) {
          throw new ApiError(
            409,
            'Unable to release reserved option order funds.',
            'WALLET_RESERVATION_RELEASE_FAILED'
          );
        }
        lockedOrder.reservedAmountPaise = 0;
      }

      if (lockedOrder.side === 'SELL' && lockedOrder.reservedQuantity > 0) {
        const releasedPos = await OptionPosition.findOneAndUpdate(
          {
            userId,
            contractSymbol: lockedOrder.contractSymbol,
            reservedQuantity: { $gte: lockedOrder.reservedQuantity },
          },
          { $inc: { reservedQuantity: -lockedOrder.reservedQuantity } },
          { new: true, session: mongoSession }
        );
        if (!releasedPos) {
          throw new ApiError(
            409,
            'Unable to release reserved option contracts.',
            'POSITION_RESERVATION_RELEASE_FAILED'
          );
        }
        lockedOrder.reservedQuantity = 0;
      }

      lockedOrder.remainingQuantity = 0;
      await lockedOrder.save({ session: mongoSession });
      cancelledOrder = lockedOrder;
    });

    const state = await getOptionsAccountState(userId);
    return {
      order: cancelledOrder.toFrontendObject(),
      ...state,
    };
  } finally {
    await mongoSession.endSession();
  }
}

export async function exitOptionPosition(userId, positionId, input = {}) {
  if (!mongoose.Types.ObjectId.isValid(positionId)) {
    throw new ApiError(400, 'Invalid option position ID.', 'INVALID_POSITION_ID');
  }
  const pos = await OptionPosition.findById(positionId);
  if (!pos) {
    throw new ApiError(404, 'Option position not found.', 'POSITION_NOT_FOUND');
  }
  if (pos.userId.toString() !== userId.toString()) {
    throw new ApiError(403, 'You do not have permission to exit this option position.', 'FORBIDDEN');
  }

  const availableQty = Math.max(0, pos.quantity - pos.reservedQuantity);
  if (availableQty <= 0) {
    throw new ApiError(
      422,
      'No unreserved contracts available to exit on this position.',
      'INSUFFICIENT_OPTION_CONTRACTS'
    );
  }

  const exitQty =
    input.quantity !== undefined && input.quantity !== null
      ? Math.floor(Number(input.quantity))
      : availableQty;

  if (!Number.isInteger(exitQty) || exitQty < 1 || exitQty > availableQty) {
    throw new ApiError(
      422,
      `Invalid exit quantity ${exitQty}. Available quantity: ${availableQty}.`,
      'INVALID_EXIT_QUANTITY'
    );
  }

  return placeOptionOrder(userId, {
    underlying: pos.underlying,
    contractSymbol: pos.contractSymbol,
    expiryDate: pos.expiryDate,
    strikePrice: pos.strikePrice,
    optionType: pos.optionType,
    side: 'SELL',
    orderType: input.orderType || 'MARKET',
    quantity: exitQty,
    limitPrice: input.limitPrice,
    triggerPrice: input.triggerPrice,
    idempotencyKey: input.idempotencyKey,
  });
}

export async function expireStaleOptionOrders({ referenceTimeMs = Date.now(), forceExpiryDate = null } = {}) {
  const activeOrders = await OptionOrder.find({
    status: { $in: ACTIVE_OPTION_ORDER_STATUSES },
  });

  const expired = [];
  for (const candidate of activeOrders) {
    const expiryMs = Date.parse(`${candidate.expiryDate}T15:30:00+05:30`);
    const isExpired =
      (forceExpiryDate && candidate.expiryDate === forceExpiryDate) ||
      (Number.isFinite(expiryMs) && referenceTimeMs >= expiryMs);

    if (!isExpired) continue;

    const mongoSession = await mongoose.startSession();
    try {
      await mongoSession.withTransaction(async () => {
        const locked = await OptionOrder.findOneAndUpdate(
          {
            _id: candidate._id,
            status: { $in: ACTIVE_OPTION_ORDER_STATUSES },
          },
          { $set: { status: 'EXPIRED', expiredAt: new Date(referenceTimeMs) } },
          { new: true, session: mongoSession }
        );
        if (!locked) return;

        if (locked.side === 'BUY' && locked.reservedAmountPaise > 0) {
          await Wallet.findOneAndUpdate(
            {
              userId: locked.userId,
              reservedBalancePaise: { $gte: locked.reservedAmountPaise },
            },
            {
              $inc: {
                reservedBalancePaise: -locked.reservedAmountPaise,
                availableBalancePaise: locked.reservedAmountPaise,
              },
            },
            { session: mongoSession }
          );
          locked.reservedAmountPaise = 0;
        }
        if (locked.side === 'SELL' && locked.reservedQuantity > 0) {
          await OptionPosition.findOneAndUpdate(
            {
              userId: locked.userId,
              contractSymbol: locked.contractSymbol,
              reservedQuantity: { $gte: locked.reservedQuantity },
            },
            { $inc: { reservedQuantity: -locked.reservedQuantity } },
            { session: mongoSession }
          );
          locked.reservedQuantity = 0;
        }
        locked.remainingQuantity = 0;
        await locked.save({ session: mongoSession });
        expired.push({ userId: locked.userId.toString(), order: locked.toFrontendObject() });
      });
    } finally {
      await mongoSession.endSession();
    }
  }
  return expired;
}

/**
 * Monitors all active LIMIT, STOP_LOSS, STOP_LIMIT, and TARGET option orders against the
 * canonical option quote stream and safely executes eligible orders using atomic transactions.
 */
export async function matchPendingOptionLimitOrders({ targetOrderId = null } = {}) {
  const filter = {
    status: { $in: ACTIVE_OPTION_ORDER_STATUSES },
    orderType: { $in: ['LIMIT', 'STOP_LOSS', 'STOP_LIMIT', 'TARGET'] },
  };
  if (targetOrderId) {
    filter._id = targetOrderId;
  }

  const activeOrders = await OptionOrder.find(filter).sort({ createdAt: 1 });
  if (activeOrders.length === 0) return [];

  const matchedEvents = [];
  const quoteCache = new Map();

  for (const candidate of activeOrders) {
    let quote = quoteCache.get(candidate.contractSymbol);
    if (quote === undefined) {
      try {
        const resolved = await getCanonicalOptionQuote({
          contractSymbol: candidate.contractSymbol,
          underlying: candidate.underlying,
          expiryDate: candidate.expiryDate,
          strikePrice: candidate.strikePrice,
          optionType: candidate.optionType,
        });
        assertFreshOptionQuote(resolved.quote);
        quote = resolved.quote;
      } catch {
        quote = null;
      }
      quoteCache.set(candidate.contractSymbol, quote);
    }

    if (!quote) continue;

    const askPaise = rupeesToPaise(quote.ask);
    const bidPaise = rupeesToPaise(quote.bid);
    const now = new Date();

    if (candidate.side === 'BUY' && candidate.orderType === 'LIMIT') {
      if (askPaise <= candidate.limitPricePaise) {
        try {
          const fillResult = await executeOptionOrderFill(candidate._id, { quoteOverride: quote });
          matchedEvents.push({
            userId: candidate.userId.toString(),
            order: fillResult.order,
            state: fillResult,
          });
        } catch {
          // Leave active on transient conflict
        }
      }
      continue;
    }

    // SELL active orders evaluate strictly using executable BID
    if (candidate.orderType === 'LIMIT') {
      if (bidPaise >= candidate.limitPricePaise) {
        try {
          const fillResult = await executeOptionOrderFill(candidate._id, { quoteOverride: quote });
          matchedEvents.push({
            userId: candidate.userId.toString(),
            order: fillResult.order,
            state: fillResult,
          });
        } catch {
          // Skip transient conflict
        }
      }
      continue;
    }

    if (candidate.orderType === 'TARGET') {
      if (bidPaise >= candidate.triggerPricePaise) {
        try {
          const fillResult = await executeOptionOrderFill(candidate._id, { quoteOverride: quote });
          matchedEvents.push({
            userId: candidate.userId.toString(),
            order: fillResult.order,
            state: fillResult,
          });
        } catch {
          // Skip transient conflict
        }
      }
      continue;
    }

    if (candidate.orderType === 'STOP_LOSS') {
      let isTriggered =
        candidate.status === 'TRIGGERED' ||
        (candidate.status === 'PARTIALLY_FILLED' && Boolean(candidate.triggeredAt)) ||
        Boolean(candidate.triggeredAt);
      let triggeredDoc = null;

      if (
        candidate.status === 'PENDING' &&
        !candidate.triggeredAt &&
        bidPaise <= candidate.triggerPricePaise
      ) {
        triggeredDoc = await OptionOrder.findOneAndUpdate(
          { _id: candidate._id, status: 'PENDING', triggeredAt: null },
          { $set: { status: 'TRIGGERED', triggeredAt: now, triggeredBidPaise: bidPaise } },
          { new: true }
        );
        if (triggeredDoc) {
          isTriggered = true;
        } else {
          // Reload in case a concurrent matcher already activated this stop-loss
          const latest = await OptionOrder.findById(candidate._id);
          isTriggered = Boolean(
            latest &&
              ACTIVE_OPTION_ORDER_STATUSES.includes(latest.status) &&
              (latest.status === 'TRIGGERED' || latest.triggeredAt)
          );
        }
      }

      if (isTriggered) {
        try {
          const fillResult = await executeOptionOrderFill(candidate._id, { quoteOverride: quote });
          matchedEvents.push({
            userId: candidate.userId.toString(),
            order: fillResult.order,
            state: fillResult,
          });
        } catch {
          if (triggeredDoc) {
            const state = await getOptionsAccountState(candidate.userId);
            matchedEvents.push({
              userId: candidate.userId.toString(),
              order: triggeredDoc.toFrontendObject(),
              state,
            });
          }
        }
      }
      continue;
    }

    if (candidate.orderType === 'STOP_LIMIT') {
      const currentStatus = candidate.status;
      let isTriggered =
        currentStatus === 'TRIGGERED' ||
        (currentStatus === 'PARTIALLY_FILLED' && Boolean(candidate.triggeredAt)) ||
        Boolean(candidate.triggeredAt);

      if (
        currentStatus === 'PENDING' &&
        !candidate.triggeredAt &&
        bidPaise <= candidate.triggerPricePaise
      ) {
        const triggered = await OptionOrder.findOneAndUpdate(
          { _id: candidate._id, status: 'PENDING', triggeredAt: null },
          { $set: { status: 'TRIGGERED', triggeredAt: now, triggeredBidPaise: bidPaise } },
          { new: true }
        );
        if (triggered) {
          isTriggered = true;
          if (bidPaise < triggered.limitPricePaise) {
            const state = await getOptionsAccountState(candidate.userId);
            matchedEvents.push({
              userId: candidate.userId.toString(),
              order: triggered.toFrontendObject(),
              state,
            });
          }
        } else {
          const latest = await OptionOrder.findById(candidate._id);
          isTriggered = Boolean(
            latest &&
              ACTIVE_OPTION_ORDER_STATUSES.includes(latest.status) &&
              (latest.status === 'TRIGGERED' || latest.triggeredAt)
          );
        }
      }

      if (isTriggered && bidPaise >= candidate.limitPricePaise) {
        try {
          const fillResult = await executeOptionOrderFill(candidate._id, { quoteOverride: quote });
          matchedEvents.push({
            userId: candidate.userId.toString(),
            order: fillResult.order,
            state: fillResult,
          });
        } catch {
          // Skip transient conflict
        }
      }
    }
  }

  return matchedEvents;
}
