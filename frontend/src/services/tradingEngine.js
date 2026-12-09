import {
  addMoney,
  calculateVirtualCharges,
  createHoldingKey,
  mulMoney,
  roundMoney,
  subMoney,
  toPaise,
} from '../utils/money.js';
import { getStockPrice } from './mockData.js';

function cloneAccountState({ wallet, holdings, orders, transactions }) {
  return {
    wallet: { ...wallet },
    holdings: holdings.map((h) => ({ ...h })),
    orders: orders.map((o) => ({ ...o })),
    transactions: (transactions || []).map((t) => ({ ...t })),
  };
}

function generateId(prefix) {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.floor(
    100 + Math.random() * 900
  )}`;
}

function upsertBuyHolding(holdings, { symbol, exchange, name, quantity, price }) {
  const key = createHoldingKey(symbol, exchange);
  const existing = holdings.find((h) => createHoldingKey(h.symbol, h.exchange) === key);

  if (existing) {
    const existingValue = existing.avgPrice * existing.quantity;
    const addedValue = price * quantity;
    const nextQty = existing.quantity + quantity;
    existing.quantity = nextQty;
    existing.avgPrice = roundMoney((existingValue + addedValue) / nextQty);
    existing.key = key;
  } else {
    holdings.push({
      key,
      symbol,
      exchange,
      name,
      quantity,
      reservedQuantity: 0,
      avgPrice: roundMoney(price),
    });
  }
}

function finalizeSellHolding(holdings, { symbol, exchange, quantity, releaseReserved = false }) {
  const key = createHoldingKey(symbol, exchange);
  const idx = holdings.findIndex((h) => createHoldingKey(h.symbol, h.exchange) === key);
  if (idx === -1) return 0;

  const holding = holdings[idx];
  const avgPrice = holding.avgPrice;
  holding.quantity = Math.max(0, holding.quantity - quantity);
  if (releaseReserved) {
    holding.reservedQuantity = Math.max(0, (holding.reservedQuantity || 0) - quantity);
  }
  if (holding.quantity === 0 && (holding.reservedQuantity || 0) === 0) {
    holdings.splice(idx, 1);
  }
  return avgPrice;
}

function createTransaction({ order, realizedPnL = 0 }) {
  const netAmount =
    order.side === 'BUY'
      ? addMoney(order.totalValue, order.charges)
      : Math.max(0, subMoney(order.totalValue, order.charges));

  return {
    id: generateId('TXN'),
    orderId: order.id,
    symbol: order.symbol,
    exchange: order.exchange,
    side: order.side,
    orderType: order.orderType,
    quantity: order.quantity,
    price: order.price,
    grossValue: order.totalValue,
    charges: order.charges,
    netAmount,
    realizedPnL: roundMoney(realizedPnL),
    timestamp: order.executedAt || order.timestamp,
  };
}

/**
 * Validates and submits a virtual Market or Limit order.
 * Pure deterministic engine operating on integer-paise math.
 */
export function submitPaperOrder(accountState, stocks, orderInput) {
  const symbol = String(orderInput?.symbol || '').trim().toUpperCase();
  const exchange = String(orderInput?.exchange || 'NSE').trim().toUpperCase();
  const side = String(orderInput?.side || '').trim().toUpperCase();
  const orderType = String(orderInput?.orderType || '').trim().toUpperCase();
  const rawQty = Number(orderInput?.quantity);
  const qty = Number.isInteger(rawQty) ? rawQty : Math.floor(rawQty);

  const stock = stocks.find((s) => s.symbol === symbol);
  if (!stock) {
    return { ok: false, error: `Invalid stock symbol "${symbol}".` };
  }
  if (exchange !== 'NSE' && exchange !== 'BSE') {
    return { ok: false, error: `Unsupported exchange "${exchange}". Choose NSE or BSE.` };
  }
  if (Array.isArray(stock.exchanges) && !stock.exchanges.includes(exchange)) {
    return { ok: false, error: `${symbol} is not listed on ${exchange}.` };
  }
  if (side !== 'BUY' && side !== 'SELL') {
    return { ok: false, error: 'Order side must be BUY or SELL.' };
  }
  if (orderType !== 'MARKET' && orderType !== 'LIMIT') {
    return { ok: false, error: 'Order type must be MARKET or LIMIT.' };
  }
  if (!Number.isFinite(rawQty) || rawQty <= 0 || rawQty !== qty) {
    return { ok: false, error: 'Quantity must be a positive whole number of shares.' };
  }

  const marketPrice = roundMoney(getStockPrice(stock, exchange));
  if (!Number.isFinite(marketPrice) || marketPrice <= 0) {
    return { ok: false, error: 'Simulated market price is currently unavailable.' };
  }

  const parsedLimit =
    orderType === 'LIMIT' ? roundMoney(Number(orderInput?.limitPrice)) : marketPrice;
  if (orderType === 'LIMIT' && (!Number.isFinite(parsedLimit) || parsedLimit <= 0)) {
    return { ok: false, error: 'Limit price must be greater than ₹0.00.' };
  }

  const next = cloneAccountState(accountState);
  const now = new Date().toISOString();
  const orderId = generateId('ORD');

  const buildRejected = (reason) => {
    const rejectedOrder = {
      id: orderId,
      symbol,
      exchange,
      side,
      orderType,
      quantity: qty,
      price: orderType === 'LIMIT' ? parsedLimit : marketPrice,
      limitPrice: orderType === 'LIMIT' ? parsedLimit : null,
      totalValue: mulMoney(orderType === 'LIMIT' ? parsedLimit : marketPrice, qty),
      charges: 0,
      status: 'REJECTED',
      rejectionReason: reason,
      timestamp: now,
    };
    next.orders.unshift(rejectedOrder);
    return { ok: false, error: reason, state: next, order: rejectedOrder };
  };

  if (side === 'BUY') {
    const canExecuteImmediately =
      orderType === 'MARKET' || toPaise(marketPrice) <= toPaise(parsedLimit);

    if (canExecuteImmediately) {
      const execPrice =
        orderType === 'LIMIT' ? Math.min(marketPrice, parsedLimit) : marketPrice;
      const orderValue = mulMoney(execPrice, qty);
      const charges = calculateVirtualCharges(orderValue).total;
      const totalDebit = addMoney(orderValue, charges);

      if (toPaise(next.wallet.availableBalance) < toPaise(totalDebit)) {
        return buildRejected(
          `Insufficient virtual balance. Required ₹${totalDebit.toLocaleString('en-IN', {
            minimumFractionDigits: 2,
          })}, available ₹${next.wallet.availableBalance.toLocaleString('en-IN', {
            minimumFractionDigits: 2,
          })}.`
        );
      }

      next.wallet.availableBalance = subMoney(next.wallet.availableBalance, totalDebit);
      upsertBuyHolding(next.holdings, {
        symbol,
        exchange,
        name: stock.name,
        quantity: qty,
        price: execPrice,
      });

      const order = {
        id: orderId,
        symbol,
        exchange,
        side,
        orderType,
        quantity: qty,
        price: execPrice,
        limitPrice: orderType === 'LIMIT' ? parsedLimit : null,
        totalValue: orderValue,
        charges,
        status: 'EXECUTED',
        timestamp: now,
        executedAt: now,
      };
      next.orders.unshift(order);
      next.transactions.unshift(createTransaction({ order, realizedPnL: 0 }));
      return { ok: true, state: next, order };
    }

    // Pending BUY Limit Order (marketPrice > limitPrice)
    const maxOrderValue = mulMoney(parsedLimit, qty);
    const maxCharges = calculateVirtualCharges(maxOrderValue).total;
    const reserveAmount = addMoney(maxOrderValue, maxCharges);

    if (toPaise(next.wallet.availableBalance) < toPaise(reserveAmount)) {
      return buildRejected(
        `Insufficient virtual balance to reserve ₹${reserveAmount.toLocaleString('en-IN', {
          minimumFractionDigits: 2,
        })} for this limit order.`
      );
    }

    next.wallet.availableBalance = subMoney(next.wallet.availableBalance, reserveAmount);
    next.wallet.reservedBalance = addMoney(next.wallet.reservedBalance, reserveAmount);

    const order = {
      id: orderId,
      symbol,
      exchange,
      side,
      orderType,
      quantity: qty,
      price: parsedLimit,
      limitPrice: parsedLimit,
      totalValue: maxOrderValue,
      charges: maxCharges,
      reservedAmount: reserveAmount,
      status: 'PENDING',
      timestamp: now,
    };
    next.orders.unshift(order);
    return { ok: true, state: next, order };
  }

  // SELL side
  const key = createHoldingKey(symbol, exchange);
  const holding = next.holdings.find((h) => createHoldingKey(h.symbol, h.exchange) === key);
  const availableShares = (holding?.quantity || 0) - (holding?.reservedQuantity || 0);

  if (!holding || availableShares < qty) {
    return buildRejected(
      `Insufficient available shares of ${symbol} on ${exchange}. Available: ${availableShares} shares.`
    );
  }

  const canExecuteSellImmediately =
    orderType === 'MARKET' || toPaise(marketPrice) >= toPaise(parsedLimit);

  if (canExecuteSellImmediately) {
    const execPrice =
      orderType === 'LIMIT' ? Math.max(marketPrice, parsedLimit) : marketPrice;
    const orderValue = mulMoney(execPrice, qty);
    const charges = calculateVirtualCharges(orderValue).total;
    const netProceeds = Math.max(0, subMoney(orderValue, charges));
    const avgCost = finalizeSellHolding(next.holdings, {
      symbol,
      exchange,
      quantity: qty,
      releaseReserved: false,
    });
    const realizedGain = subMoney(mulMoney(subMoney(execPrice, avgCost), qty), charges);

    next.wallet.availableBalance = addMoney(next.wallet.availableBalance, netProceeds);
    next.wallet.realizedPnL = addMoney(next.wallet.realizedPnL, realizedGain);

    const order = {
      id: orderId,
      symbol,
      exchange,
      side,
      orderType,
      quantity: qty,
      price: execPrice,
      limitPrice: orderType === 'LIMIT' ? parsedLimit : null,
      totalValue: orderValue,
      charges,
      realizedPnL: realizedGain,
      status: 'EXECUTED',
      timestamp: now,
      executedAt: now,
    };
    next.orders.unshift(order);
    next.transactions.unshift(createTransaction({ order, realizedPnL: realizedGain }));
    return { ok: true, state: next, order };
  }

  // Pending SELL Limit Order (marketPrice < limitPrice) -> reserve shares
  holding.reservedQuantity = (holding.reservedQuantity || 0) + qty;
  const limitValue = mulMoney(parsedLimit, qty);
  const estCharges = calculateVirtualCharges(limitValue).total;

  const order = {
    id: orderId,
    symbol,
    exchange,
    side,
    orderType,
    quantity: qty,
    price: parsedLimit,
    limitPrice: parsedLimit,
    totalValue: limitValue,
    charges: estCharges,
    reservedShares: qty,
    status: 'PENDING',
    timestamp: now,
  };
  next.orders.unshift(order);
  return { ok: true, state: next, order };
}

/**
 * Cancels a PENDING order and releases any reserved funds or shares.
 */
export function cancelPaperOrder(accountState, orderId) {
  const next = cloneAccountState(accountState);
  const order = next.orders.find((o) => o.id === orderId);

  if (!order) {
    return { ok: false, error: 'Order not found.' };
  }
  if (order.status !== 'PENDING') {
    return { ok: false, error: `Cannot cancel order with status ${order.status}.` };
  }

  if (order.side === 'BUY') {
    const refund = Number(order.reservedAmount || 0);
    next.wallet.reservedBalance = Math.max(0, subMoney(next.wallet.reservedBalance, refund));
    next.wallet.availableBalance = addMoney(next.wallet.availableBalance, refund);
  } else {
    const key = createHoldingKey(order.symbol, order.exchange);
    const holding = next.holdings.find((h) => createHoldingKey(h.symbol, h.exchange) === key);
    if (holding) {
      holding.reservedQuantity = Math.max(
        0,
        (holding.reservedQuantity || 0) - Number(order.reservedShares || order.quantity)
      );
    }
  }

  order.status = 'CANCELLED';
  order.cancelledAt = new Date().toISOString();
  return { ok: true, state: next, order };
}

/**
 * Evaluates all PENDING limit orders against latest simulated prices and executes eligible ones once.
 */
export function matchPendingLimitOrders(accountState, stocks) {
  const hasPending = accountState.orders.some((o) => o.status === 'PENDING');
  if (!hasPending) {
    return { state: accountState, executedOrders: [] };
  }

  const next = cloneAccountState(accountState);
  const executedOrders = [];
  const now = new Date().toISOString();

  // Process oldest pending orders first
  for (let i = next.orders.length - 1; i >= 0; i -= 1) {
    const order = next.orders[i];
    if (order.status !== 'PENDING') continue;

    const stock = stocks.find((s) => s.symbol === order.symbol);
    if (!stock) continue;

    const marketPrice = roundMoney(getStockPrice(stock, order.exchange));
    if (marketPrice <= 0) continue;

    if (order.side === 'BUY' && toPaise(marketPrice) <= toPaise(order.limitPrice)) {
      const execPrice = Math.min(marketPrice, order.limitPrice);
      const actualValue = mulMoney(execPrice, order.quantity);
      const actualCharges = calculateVirtualCharges(actualValue).total;
      const actualCost = addMoney(actualValue, actualCharges);
      const reservedAmt = Number(order.reservedAmount || actualCost);

      // Guard if somehow actualCost > reservedAmt (should never happen since execPrice <= limitPrice)
      if (toPaise(actualCost) > toPaise(reservedAmt)) continue;

      const excessRefund = subMoney(reservedAmt, actualCost);
      next.wallet.reservedBalance = Math.max(
        0,
        subMoney(next.wallet.reservedBalance, reservedAmt)
      );
      next.wallet.availableBalance = addMoney(next.wallet.availableBalance, excessRefund);

      upsertBuyHolding(next.holdings, {
        symbol: order.symbol,
        exchange: order.exchange,
        name: stock.name,
        quantity: order.quantity,
        price: execPrice,
      });

      order.status = 'EXECUTED';
      order.price = execPrice;
      order.totalValue = actualValue;
      order.charges = actualCharges;
      order.reservedAmount = 0;
      order.executedAt = now;

      next.transactions.unshift(createTransaction({ order, realizedPnL: 0 }));
      executedOrders.push(order);
    } else if (order.side === 'SELL' && toPaise(marketPrice) >= toPaise(order.limitPrice)) {
      const execPrice = Math.max(marketPrice, order.limitPrice);
      const actualValue = mulMoney(execPrice, order.quantity);
      const actualCharges = calculateVirtualCharges(actualValue).total;
      const netProceeds = Math.max(0, subMoney(actualValue, actualCharges));

      const avgCost = finalizeSellHolding(next.holdings, {
        symbol: order.symbol,
        exchange: order.exchange,
        quantity: order.quantity,
        releaseReserved: true,
      });

      const realizedGain = subMoney(
        mulMoney(subMoney(execPrice, avgCost), order.quantity),
        actualCharges
      );
      next.wallet.availableBalance = addMoney(next.wallet.availableBalance, netProceeds);
      next.wallet.realizedPnL = addMoney(next.wallet.realizedPnL, realizedGain);

      order.status = 'EXECUTED';
      order.price = execPrice;
      order.totalValue = actualValue;
      order.charges = actualCharges;
      order.reservedShares = 0;
      order.realizedPnL = realizedGain;
      order.executedAt = now;

      next.transactions.unshift(createTransaction({ order, realizedPnL: realizedGain }));
      executedOrders.push(order);
    }
  }

  if (executedOrders.length === 0) {
    return { state: accountState, executedOrders: [] };
  }

  return { state: next, executedOrders };
}
