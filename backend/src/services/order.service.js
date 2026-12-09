import Order from '../models/Order.js';
import { ApiError } from '../utils/ApiError.js';
import { getTradeTransactionsForUser } from './transaction.service.js';

export async function getOrdersAndTransactionsForUser(userId) {
  const [ordersDocs, transactions] = await Promise.all([
    Order.find({ userId }).sort({ createdAt: -1 }).limit(200),
    getTradeTransactionsForUser(userId),
  ]);

  return {
    orders: ordersDocs.map((o) => o.toFrontendObject()),
    transactions,
  };
}

export async function getOrderByIdForUser(userId, orderId) {
  const order = await Order.findById(orderId);
  if (!order) {
    throw new ApiError(404, 'Order not found.', 'ORDER_NOT_FOUND');
  }
  if (order.userId.toString() !== userId.toString()) {
    throw new ApiError(403, 'You do not have permission to view this order.', 'FORBIDDEN');
  }
  return order.toFrontendObject();
}
