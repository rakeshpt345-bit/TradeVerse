import apiClient, { isMockMode } from './apiClient.js';

export function generateIdempotencyKey() {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `ord-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function isRetryableNetworkError(err) {
  if (!err || err.isRateLimited || err.status === 429) return false;
  // Never retry explicit 4xx client/business validation errors
  if (typeof err.status === 'number' && err.status >= 400 && err.status < 500) {
    return false;
  }
  return true;
}

export const orderService = {
  async getOrders() {
    if (isMockMode()) {
      return { orders: [], transactions: [], source: 'SIMULATED' };
    }
    return apiClient.get('/orders');
  },

  async getTransactions() {
    if (isMockMode()) {
      return { transactions: [], source: 'SIMULATED' };
    }
    return apiClient.get('/transactions');
  },

  async placeOrder(orderPayload) {
    const payload = {
      ...orderPayload,
      idempotencyKey: orderPayload?.idempotencyKey || generateIdempotencyKey(),
    };

    if (isMockMode()) {
      return { order: payload, source: 'SIMULATED' };
    }

    try {
      return await apiClient.post('/orders', payload);
    } catch (err) {
      if (isRetryableNetworkError(err)) {
        // Retry once with the exact same idempotencyKey to prevent duplicate order execution
        return apiClient.post('/orders', payload);
      }
      throw err;
    }
  },

  async cancelOrder(orderId) {
    if (isMockMode()) {
      return { orderId, status: 'CANCELLED', source: 'SIMULATED' };
    }
    return apiClient.patch(`/orders/${encodeURIComponent(orderId)}/cancel`);
  },
};
