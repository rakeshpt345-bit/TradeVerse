import mongoose from 'mongoose';
import { getEnv } from '../config/environment.js';
import Holding from '../models/Holding.js';
import Order from '../models/Order.js';
import Transaction from '../models/Transaction.js';
import Wallet from '../models/Wallet.js';
import { ApiError } from '../utils/ApiError.js';
import {
  calculateProfitLoss,
  calculateWeightedAverage,
} from '../utils/calculations.js';
import {
  calculateVirtualChargesPaise,
  multiplyPaise,
  rupeesToPaise,
} from '../utils/money.js';
import {
  assertFreshMarketQuote,
  getAuthoritativeStockDoc,
} from './marketData.service.js';
import { getOrdersAndTransactionsForUser } from './order.service.js';
import { getPortfolioForUser } from './portfolio.service.js';
import { syncWalletInvestedAmount } from './wallet.service.js';

async function buildAccountSnapshotResponse(userId, primaryOrder) {
  const [walletDoc, portfolioData, historyData] = await Promise.all([
    Wallet.findOne({ userId }),
    getPortfolioForUser(userId),
    getOrdersAndTransactionsForUser(userId),
  ]);

  return {
    order: primaryOrder.toFrontendObject(),
    wallet: walletDoc.toFrontendObject(),
    holdings: portfolioData.holdings,
    orders: historyData.orders,
    transactions: historyData.transactions,
  };
}

function inferRejectionCode(reason = '') {
  const lower = reason.toLowerCase();
  if (lower.includes('share')) return 'INSUFFICIENT_SHARES';
  return 'INSUFFICIENT_BALANCE';
}

async function resolveIdempotentResponse(userId, existingOrder) {
  if (existingOrder.status === 'REJECTED') {
    const historyData = await getOrdersAndTransactionsForUser(userId);
    throw new ApiError(
      422,
      existingOrder.rejectionReason || 'Order was rejected.',
      inferRejectionCode(existingOrder.rejectionReason || ''),
      {
        order: existingOrder.toFrontendObject(),
        orders: historyData.orders,
      }
    );
  }
  return buildAccountSnapshotResponse(userId, existingOrder);
}

async function recordRejectedOrder({
  userId,
  stockDoc,
  symbol,
  exchange,
  side,
  orderType,
  quantity,
  limitPricePaise,
  idempotencyKey,
  reason,
}) {
  try {
    const rejected = await Order.create({
      userId,
      stockId: stockDoc?._id || null,
      symbol,
      exchange,
      side,
      orderType,
      quantity,
      filledQuantity: 0,
      remainingQuantity: quantity,
      limitPricePaise: limitPricePaise || null,
      averageExecutionPricePaise: 0,
      totalValuePaise: 0,
      chargesPaise: 0,
      status: 'REJECTED',
      rejectionReason: reason,
      idempotencyKey: idempotencyKey || null,
    });

    const historyData = await getOrdersAndTransactionsForUser(userId);
    return {
      rejectedOrder: rejected.toFrontendObject(),
      orders: historyData.orders,
    };
  } catch (err) {
    // Handle concurrent duplicate rejection with the same idempotencyKey
    if (err?.code === 11000 && idempotencyKey) {
      const existing = await Order.findOne({ userId, idempotencyKey });
      if (existing) {
        const historyData = await getOrdersAndTransactionsForUser(userId);
        return {
          rejectedOrder: existing.toFrontendObject(),
          orders: historyData.orders,
        };
      }
    }
    throw err;
  }
}

async function applyBuyHoldingUpdate({
  userId,
  stockDoc,
  quantity,
  execPricePaise,
  chargesPaise = 0,
  session,
}) {
  const existing = await Holding.findOne({
    userId,
    symbol: stockDoc.symbol,
    exchange: stockDoc.exchange,
  }).session(session);

  if (existing) {
    const avg = calculateWeightedAverage({
      existingQuantity: existing.quantity,
      existingCostBasisPaise: existing.totalCostBasisPaise,
      addedQuantity: quantity,
      addedPricePaise: execPricePaise,
      addedChargesPaise: chargesPaise,
    });
    existing.quantity = avg.totalQuantity;
    existing.totalCostBasisPaise = avg.totalCostBasisPaise;
    existing.averageBuyPricePaise = avg.averageBuyPricePaise;
    await existing.save({ session });
  } else {
    const totalCostBasisPaise = multiplyPaise(execPricePaise, quantity) + chargesPaise;
    const avgBuyPricePaise = Math.round(totalCostBasisPaise / quantity);
    await Holding.create(
      [
        {
          userId,
          stockId: stockDoc._id,
          symbol: stockDoc.symbol,
          exchange: stockDoc.exchange,
          companyName: stockDoc.companyName,
          quantity,
          reservedQuantity: 0,
          averageBuyPricePaise: avgBuyPricePaise,
          totalCostBasisPaise,
          realizedPnLPaise: 0,
        },
      ],
      { session }
    );
  }

  await syncWalletInvestedAmount(userId, session);
}

/**
 * Places a MARKET or LIMIT order atomically using MongoDB transactions.
 * Server is the single source of truth for execution prices, charges, balances, and holdings.
 */
export async function placeOrder(userId, orderInput) {
  const symbol = String(orderInput.symbol).trim().toUpperCase();
  const exchange = String(orderInput.exchange).trim().toUpperCase();
  const side = String(orderInput.side).trim().toUpperCase();
  const orderType = String(orderInput.orderType).trim().toUpperCase();
  const quantity = Math.floor(Number(orderInput.quantity));
  const limitPricePaise =
    orderType === 'LIMIT' ? rupeesToPaise(orderInput.limitPrice) : null;
  const idempotencyKey = orderInput.idempotencyKey
    ? String(orderInput.idempotencyKey).trim()
    : null;
  const chargesBps = getEnv().VIRTUAL_TRADING_CHARGES_BPS;

  // Idempotency short-circuit for previously completed or rejected requests
  if (idempotencyKey) {
    const existingOrder = await Order.findOne({ userId, idempotencyKey });
    if (existingOrder) {
      return resolveIdempotentResponse(userId, existingOrder);
    }
  }

  const session = await mongoose.startSession();
  let createdOrder = null;
  let stockRefForRejection = null;

  try {
    await session.withTransaction(async () => {
      if (idempotencyKey) {
        const existingInTx = await Order.findOne({ userId, idempotencyKey }).session(
          session
        );
        if (existingInTx) {
          createdOrder = existingInTx;
          return;
        }
      }

      const stockDoc = await getAuthoritativeStockDoc(symbol, exchange, session);
      stockRefForRejection = stockDoc;
      assertFreshMarketQuote(stockDoc);

      const marketPricePaise = stockDoc.currentPricePaise;
      const now = new Date();

      if (side === 'BUY') {
        const canExecuteImmediately =
          orderType === 'MARKET' || marketPricePaise <= limitPricePaise;

        if (canExecuteImmediately) {
          const execPricePaise =
            orderType === 'LIMIT'
              ? Math.min(marketPricePaise, limitPricePaise)
              : marketPricePaise;
          const orderValuePaise = multiplyPaise(execPricePaise, quantity);
          const chargesPaise = calculateVirtualChargesPaise(orderValuePaise, chargesBps);
          const totalDebitPaise = orderValuePaise + chargesPaise;

          const updatedWallet = await Wallet.findOneAndUpdate(
            {
              userId,
              availableBalancePaise: { $gte: totalDebitPaise },
            },
            {
              $inc: { availableBalancePaise: -totalDebitPaise },
            },
            { new: true, session }
          );

          if (!updatedWallet) {
            throw new ApiError(
              422,
              'Insufficient virtual balance to execute this buy order.',
              'INSUFFICIENT_BALANCE'
            );
          }

          await applyBuyHoldingUpdate({
            userId,
            stockDoc,
            quantity,
            execPricePaise,
            chargesPaise,
            session,
          });

          const [orderDoc] = await Order.create(
            [
              {
                userId,
                stockId: stockDoc._id,
                symbol,
                exchange,
                side,
                orderType,
                quantity,
                filledQuantity: quantity,
                remainingQuantity: 0,
                limitPricePaise,
                averageExecutionPricePaise: execPricePaise,
                totalValuePaise: orderValuePaise,
                chargesPaise,
                reservedAmountPaise: 0,
                reservedQuantity: 0,
                status: 'EXECUTED',
                idempotencyKey,
                executedAt: now,
              },
            ],
            { session }
          );

          await Transaction.create(
            [
              {
                userId,
                orderId: orderDoc._id,
                type: 'BUY',
                symbol,
                exchange,
                quantity,
                pricePaise: execPricePaise,
                totalAmountPaise: totalDebitPaise,
                chargesPaise,
                realizedPnLPaise: 0,
                description: `Bought ${quantity} shares of ${symbol} (${exchange})`,
              },
            ],
            { session }
          );

          createdOrder = orderDoc;
          return;
        }

        // BUY LIMIT pending (marketPrice > limitPrice): reserve funds atomically
        const reserveValuePaise = multiplyPaise(limitPricePaise, quantity);
        const reserveChargesPaise = calculateVirtualChargesPaise(reserveValuePaise, chargesBps);
        const reserveTotalPaise = reserveValuePaise + reserveChargesPaise;

        const updatedWallet = await Wallet.findOneAndUpdate(
          {
            userId,
            availableBalancePaise: { $gte: reserveTotalPaise },
          },
          {
            $inc: {
              availableBalancePaise: -reserveTotalPaise,
              reservedBalancePaise: reserveTotalPaise,
            },
          },
          { new: true, session }
        );

        if (!updatedWallet) {
          throw new ApiError(
            422,
            'Insufficient virtual balance to reserve funds for this buy limit order.',
            'INSUFFICIENT_BALANCE'
          );
        }

        const [orderDoc] = await Order.create(
          [
            {
              userId,
              stockId: stockDoc._id,
              symbol,
              exchange,
              side,
              orderType,
              quantity,
              filledQuantity: 0,
              remainingQuantity: quantity,
              limitPricePaise,
              averageExecutionPricePaise: 0,
              totalValuePaise: reserveValuePaise,
              chargesPaise: reserveChargesPaise,
              reservedAmountPaise: reserveTotalPaise,
              reservedQuantity: 0,
              status: 'PENDING',
              idempotencyKey,
            },
          ],
          { session }
        );

        createdOrder = orderDoc;
        return;
      }

      // SELL side
      const holding = await Holding.findOne({ userId, symbol, exchange }).session(session);
      const availableShares = holding
        ? Math.max(0, holding.quantity - holding.reservedQuantity)
        : 0;

      if (!holding || availableShares < quantity) {
        throw new ApiError(
          422,
          `Insufficient available shares of ${symbol} on ${exchange}. Available: ${availableShares}.`,
          'INSUFFICIENT_SHARES'
        );
      }

      const canExecuteSellImmediately =
        orderType === 'MARKET' || marketPricePaise >= limitPricePaise;

      if (canExecuteSellImmediately) {
        const execPricePaise =
          orderType === 'LIMIT'
            ? Math.max(marketPricePaise, limitPricePaise)
            : marketPricePaise;
        const orderValuePaise = multiplyPaise(execPricePaise, quantity);
        const chargesPaise = calculateVirtualChargesPaise(orderValuePaise, chargesBps);

        const pnl = calculateProfitLoss({
          holdingQuantity: holding.quantity,
          holdingCostBasisPaise: holding.totalCostBasisPaise,
          holdingAveragePricePaise: holding.averageBuyPricePaise,
          sellQuantity: quantity,
          sellPricePaise: execPricePaise,
          chargesPaise,
        });

        if (pnl.remainingQuantity === 0 && holding.reservedQuantity === 0) {
          await Holding.deleteOne({ _id: holding._id }).session(session);
        } else {
          holding.quantity = pnl.remainingQuantity;
          holding.totalCostBasisPaise = pnl.remainingCostBasisPaise;
          holding.averageBuyPricePaise = pnl.remainingAveragePricePaise;
          holding.realizedPnLPaise += pnl.realizedPnLPaise;
          await holding.save({ session });
        }

        await Wallet.updateOne(
          { userId },
          {
            $inc: {
              availableBalancePaise: pnl.netProceedsPaise,
              realizedPnLPaise: pnl.realizedPnLPaise,
            },
          },
          { session }
        );

        await syncWalletInvestedAmount(userId, session);

        const [orderDoc] = await Order.create(
          [
            {
              userId,
              stockId: stockDoc._id,
              symbol,
              exchange,
              side,
              orderType,
              quantity,
              filledQuantity: quantity,
              remainingQuantity: 0,
              limitPricePaise,
              averageExecutionPricePaise: execPricePaise,
              totalValuePaise: orderValuePaise,
              chargesPaise,
              realizedPnLPaise: pnl.realizedPnLPaise,
              status: 'EXECUTED',
              idempotencyKey,
              executedAt: now,
            },
          ],
          { session }
        );

        await Transaction.create(
          [
            {
              userId,
              orderId: orderDoc._id,
              type: 'SELL',
              symbol,
              exchange,
              quantity,
              pricePaise: execPricePaise,
              totalAmountPaise: pnl.netProceedsPaise,
              chargesPaise,
              realizedPnLPaise: pnl.realizedPnLPaise,
              description: `Sold ${quantity} shares of ${symbol} (${exchange})`,
            },
          ],
          { session }
        );

        createdOrder = orderDoc;
        return;
      }

      // SELL LIMIT pending (marketPrice < limitPrice): reserve shares atomically
      const reservedHolding = await Holding.findOneAndUpdate(
        {
          _id: holding._id,
          $expr: {
            $gte: [{ $subtract: ['$quantity', '$reservedQuantity'] }, quantity],
          },
        },
        {
          $inc: { reservedQuantity: quantity },
        },
        { new: true, session }
      );

      if (!reservedHolding) {
        throw new ApiError(
          422,
          `Insufficient available shares of ${symbol} on ${exchange}.`,
          'INSUFFICIENT_SHARES'
        );
      }

      const estValuePaise = multiplyPaise(limitPricePaise, quantity);
      const estChargesPaise = calculateVirtualChargesPaise(estValuePaise, chargesBps);

      const [orderDoc] = await Order.create(
        [
          {
            userId,
            stockId: stockDoc._id,
            symbol,
            exchange,
            side,
            orderType,
            quantity,
            filledQuantity: 0,
            remainingQuantity: quantity,
            limitPricePaise,
            averageExecutionPricePaise: 0,
            totalValuePaise: estValuePaise,
            chargesPaise: estChargesPaise,
            reservedAmountPaise: 0,
            reservedQuantity: quantity,
            status: 'PENDING',
            idempotencyKey,
          },
        ],
        { session }
      );

      createdOrder = orderDoc;
    });

    if (createdOrder.status === 'REJECTED') {
      return resolveIdempotentResponse(userId, createdOrder);
    }

    return buildAccountSnapshotResponse(userId, createdOrder);
  } catch (err) {
    // Handle concurrent duplicate idempotencyKey race (E11000 or WriteConflict)
    if (
      idempotencyKey &&
      (err?.code === 11000 ||
        err?.code === 112 ||
        err?.errorLabels?.includes('TransientTransactionError'))
    ) {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const winner = await Order.findOne({ userId, idempotencyKey });
        if (winner) {
          return resolveIdempotentResponse(userId, winner);
        }
        await new Promise((r) => setTimeout(r, 40));
      }
    }

    if (
      err instanceof ApiError &&
      (err.code === 'INSUFFICIENT_BALANCE' || err.code === 'INSUFFICIENT_SHARES')
    ) {
      const rejectionData = await recordRejectedOrder({
        userId,
        stockDoc: stockRefForRejection,
        symbol,
        exchange,
        side,
        orderType,
        quantity,
        limitPricePaise,
        idempotencyKey,
        reason: err.message,
      });
      throw new ApiError(422, err.message, err.code, {
        order: rejectionData.rejectedOrder,
        orders: rejectionData.orders,
      });
    }
    throw err;
  } finally {
    await session.endSession();
  }
}

/**
 * Atomically cancels a PENDING order and verifies reservation release succeeds.
 * Aborts the entire MongoDB transaction if wallet or holding reservation release fails.
 */
export async function cancelOrder(userId, orderId) {
  const session = await mongoose.startSession();
  let cancelledOrder = null;

  try {
    await session.withTransaction(async () => {
      const claimed = await Order.findOneAndUpdate(
        { _id: orderId, userId, status: 'PENDING' },
        { $set: { status: 'CANCELLED', cancelledAt: new Date() } },
        { new: true, session }
      );

      if (!claimed) {
        const existing = await Order.findById(orderId).session(session);
        if (!existing) {
          throw new ApiError(404, 'Order not found.', 'ORDER_NOT_FOUND');
        }
        if (existing.userId.toString() !== userId.toString()) {
          throw new ApiError(403, 'You are not authorized to cancel this order.', 'FORBIDDEN');
        }
        throw new ApiError(
          422,
          `Cannot cancel order with status ${existing.status}.`,
          'ORDER_NOT_CANCELLABLE'
        );
      }

      if (claimed.side === 'BUY' && claimed.reservedAmountPaise > 0) {
        const releaseAmt = claimed.reservedAmountPaise;
        const releasedWallet = await Wallet.findOneAndUpdate(
          { userId, reservedBalancePaise: { $gte: releaseAmt } },
          {
            $inc: {
              reservedBalancePaise: -releaseAmt,
              availableBalancePaise: releaseAmt,
            },
          },
          { new: true, session }
        );

        if (!releasedWallet) {
          throw new ApiError(
            422,
            'Failed to release reserved wallet funds during order cancellation.',
            'RESERVATION_RELEASE_FAILED'
          );
        }

        claimed.reservedAmountPaise = 0;
        await claimed.save({ session });
      } else if (claimed.side === 'SELL' && claimed.reservedQuantity > 0) {
        const releaseQty = claimed.reservedQuantity;
        const releasedHolding = await Holding.findOneAndUpdate(
          {
            userId,
            symbol: claimed.symbol,
            exchange: claimed.exchange,
            reservedQuantity: { $gte: releaseQty },
          },
          {
            $inc: { reservedQuantity: -releaseQty },
          },
          { new: true, session }
        );

        if (!releasedHolding) {
          throw new ApiError(
            422,
            'Failed to release reserved holding shares during order cancellation.',
            'RESERVATION_RELEASE_FAILED'
          );
        }

        claimed.reservedQuantity = 0;
        await claimed.save({ session });
      }

      cancelledOrder = claimed;
    });

    return buildAccountSnapshotResponse(userId, cancelledOrder);
  } finally {
    await session.endSession();
  }
}

/**
 * Concurrency-safe background matcher for PENDING limit orders.
 * Uses atomic PENDING -> EXECUTING transition inside a MongoDB transaction to guarantee
 * single execution and safe resolution against concurrent cancellation.
 */
export async function matchPendingLimitOrders() {
  const pendingOrders = await Order.find({ status: 'PENDING' }).sort({ createdAt: 1 });
  if (pendingOrders.length === 0) return [];

  const chargesBps = getEnv().VIRTUAL_TRADING_CHARGES_BPS;
  const executedSummaries = [];

  for (const candidate of pendingOrders) {
    const session = await mongoose.startSession();
    try {
      let matchedResult = null;

      await session.withTransaction(async () => {
        const stockDoc = await getAuthoritativeStockDoc(
          candidate.symbol,
          candidate.exchange,
          session
        );
        assertFreshMarketQuote(stockDoc);

        const marketPricePaise = stockDoc.currentPricePaise;
        const buyEligible =
          candidate.side === 'BUY' && marketPricePaise <= candidate.limitPricePaise;
        const sellEligible =
          candidate.side === 'SELL' && marketPricePaise >= candidate.limitPricePaise;

        if (!buyEligible && !sellEligible) {
          return;
        }

        const claimed = await Order.findOneAndUpdate(
          { _id: candidate._id, status: 'PENDING' },
          { $set: { status: 'EXECUTING' } },
          { new: true, session }
        );

        if (!claimed) {
          return;
        }

        const now = new Date();

        if (claimed.side === 'BUY') {
          const execPricePaise = Math.min(marketPricePaise, claimed.limitPricePaise);
          const actualValuePaise = multiplyPaise(execPricePaise, claimed.quantity);
          const actualChargesPaise = calculateVirtualChargesPaise(actualValuePaise, chargesBps);
          const actualCostPaise = actualValuePaise + actualChargesPaise;
          const reservedAmtPaise = claimed.reservedAmountPaise;
          const excessRefundPaise = Math.max(0, reservedAmtPaise - actualCostPaise);

          const updatedWallet = await Wallet.findOneAndUpdate(
            {
              userId: claimed.userId,
              reservedBalancePaise: { $gte: reservedAmtPaise },
            },
            {
              $inc: {
                reservedBalancePaise: -reservedAmtPaise,
                availableBalancePaise: excessRefundPaise,
              },
            },
            { new: true, session }
          );

          if (!updatedWallet) {
            throw new ApiError(422, 'Reserved wallet funds mismatch.', 'RESERVATION_MISMATCH');
          }

          await applyBuyHoldingUpdate({
            userId: claimed.userId,
            stockDoc,
            quantity: claimed.quantity,
            execPricePaise,
            chargesPaise: actualChargesPaise,
            session,
          });

          claimed.status = 'EXECUTED';
          claimed.filledQuantity = claimed.quantity;
          claimed.remainingQuantity = 0;
          claimed.averageExecutionPricePaise = execPricePaise;
          claimed.totalValuePaise = actualValuePaise;
          claimed.chargesPaise = actualChargesPaise;
          claimed.reservedAmountPaise = 0;
          claimed.executedAt = now;
          await claimed.save({ session });

          await Transaction.create(
            [
              {
                userId: claimed.userId,
                orderId: claimed._id,
                type: 'BUY',
                symbol: claimed.symbol,
                exchange: claimed.exchange,
                quantity: claimed.quantity,
                pricePaise: execPricePaise,
                totalAmountPaise: actualCostPaise,
                chargesPaise: actualChargesPaise,
                realizedPnLPaise: 0,
                description: `Limit BUY executed: ${claimed.quantity} ${claimed.symbol} (${claimed.exchange})`,
              },
            ],
            { session }
          );

          matchedResult = {
            userId: claimed.userId.toString(),
            order: claimed.toFrontendObject(),
          };
          return;
        }

        // SELL LIMIT execution
        const execPricePaise = Math.max(marketPricePaise, claimed.limitPricePaise);
        const holding = await Holding.findOne({
          userId: claimed.userId,
          symbol: claimed.symbol,
          exchange: claimed.exchange,
          reservedQuantity: { $gte: claimed.quantity },
        }).session(session);

        if (!holding) {
          throw new ApiError(422, 'Reserved shares not found.', 'RESERVATION_MISMATCH');
        }

        const actualValuePaise = multiplyPaise(execPricePaise, claimed.quantity);
        const actualChargesPaise = calculateVirtualChargesPaise(actualValuePaise, chargesBps);

        const pnl = calculateProfitLoss({
          holdingQuantity: holding.quantity,
          holdingCostBasisPaise: holding.totalCostBasisPaise,
          holdingAveragePricePaise: holding.averageBuyPricePaise,
          sellQuantity: claimed.quantity,
          sellPricePaise: execPricePaise,
          chargesPaise: actualChargesPaise,
        });

        const nextReserved = Math.max(0, holding.reservedQuantity - claimed.quantity);
        if (pnl.remainingQuantity === 0 && nextReserved === 0) {
          await Holding.deleteOne({ _id: holding._id }).session(session);
        } else {
          holding.quantity = pnl.remainingQuantity;
          holding.reservedQuantity = nextReserved;
          holding.totalCostBasisPaise = pnl.remainingCostBasisPaise;
          holding.averageBuyPricePaise = pnl.remainingAveragePricePaise;
          holding.realizedPnLPaise += pnl.realizedPnLPaise;
          await holding.save({ session });
        }

        await Wallet.updateOne(
          { userId: claimed.userId },
          {
            $inc: {
              availableBalancePaise: pnl.netProceedsPaise,
              realizedPnLPaise: pnl.realizedPnLPaise,
            },
          },
          { session }
        );

        await syncWalletInvestedAmount(claimed.userId, session);

        claimed.status = 'EXECUTED';
        claimed.filledQuantity = claimed.quantity;
        claimed.remainingQuantity = 0;
        claimed.averageExecutionPricePaise = execPricePaise;
        claimed.totalValuePaise = actualValuePaise;
        claimed.chargesPaise = actualChargesPaise;
        claimed.reservedQuantity = 0;
        claimed.realizedPnLPaise = pnl.realizedPnLPaise;
        claimed.executedAt = now;
        await claimed.save({ session });

        await Transaction.create(
          [
            {
              userId: claimed.userId,
              orderId: claimed._id,
              type: 'SELL',
              symbol: claimed.symbol,
              exchange: claimed.exchange,
              quantity: claimed.quantity,
              pricePaise: execPricePaise,
              totalAmountPaise: pnl.netProceedsPaise,
              chargesPaise: actualChargesPaise,
              realizedPnLPaise: pnl.realizedPnLPaise,
              description: `Limit SELL executed: ${claimed.quantity} ${claimed.symbol} (${claimed.exchange})`,
            },
          ],
          { session }
        );

        matchedResult = {
          userId: claimed.userId.toString(),
          order: claimed.toFrontendObject(),
        };
      });

      if (matchedResult) {
        executedSummaries.push(matchedResult);
      }
    } catch {
      // Skip individual stale/invalid orders without blocking other matches
    } finally {
      await session.endSession();
    }
  }

  return executedSummaries;
}
