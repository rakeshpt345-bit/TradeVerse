import * as orderService from '../services/order.service.js';
import * as tradingService from '../services/trading.service.js';
import {
  emitPrivateOrderUpdate,
  emitPrivatePortfolioUpdate,
} from '../sockets/market.socket.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const placeOrder = asyncHandler(async (req, res) => {
  const result = await tradingService.placeOrder(req.user._id, req.body);

  emitPrivateOrderUpdate(req.user._id.toString(), { order: result.order });
  emitPrivatePortfolioUpdate(req.user._id.toString(), {
    wallet: result.wallet,
    holdings: result.holdings,
  });

  return res.status(201).json({
    ...result,
    source: 'SIMULATED',
    timestamp: new Date().toISOString(),
  });
});

export const getOrders = asyncHandler(async (req, res) => {
  const result = await orderService.getOrdersAndTransactionsForUser(req.user._id);
  return res.status(200).json({
    ...result,
    source: 'SIMULATED',
    timestamp: new Date().toISOString(),
  });
});

export const getOrderById = asyncHandler(async (req, res) => {
  const order = await orderService.getOrderByIdForUser(req.user._id, req.params.id);
  return res.status(200).json({
    order,
    source: 'SIMULATED',
    timestamp: new Date().toISOString(),
  });
});

export const cancelOrder = asyncHandler(async (req, res) => {
  const result = await tradingService.cancelOrder(req.user._id, req.params.id);

  emitPrivateOrderUpdate(req.user._id.toString(), { order: result.order });
  emitPrivatePortfolioUpdate(req.user._id.toString(), {
    wallet: result.wallet,
    holdings: result.holdings,
  });

  return res.status(200).json({
    ...result,
    source: 'SIMULATED',
    timestamp: new Date().toISOString(),
  });
});
