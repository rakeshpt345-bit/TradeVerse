import Holding from '../models/Holding.js';
import Stock from '../models/Stock.js';
import Transaction from '../models/Transaction.js';
import Wallet from '../models/Wallet.js';
import { calculateUnrealizedPnL } from '../utils/calculations.js';
import { paiseToRupees } from '../utils/money.js';

const RANGE_DURATION_MS = {
  '1W': 7 * 24 * 60 * 60 * 1000,
  '1M': 30 * 24 * 60 * 60 * 1000,
  '3M': 90 * 24 * 60 * 60 * 1000,
  '6M': 180 * 24 * 60 * 60 * 1000,
  '1Y': 365 * 24 * 60 * 60 * 1000,
  ALL: null,
};

function calcGrowthPercent(equityPaise, initialBalancePaise) {
  if (!initialBalancePaise || initialBalancePaise <= 0) return 0;
  return Number((((equityPaise - initialBalancePaise) / initialBalancePaise) * 100).toFixed(2));
}

export async function getPortfolioForUser(userId) {
  const [holdings, wallet] = await Promise.all([
    Holding.find({ userId }).sort({ symbol: 1, exchange: 1 }),
    Wallet.findOne({ userId }),
  ]);

  const stockDocs =
    holdings.length > 0
      ? await Stock.find({
          $or: holdings.map((h) => ({ symbol: h.symbol, exchange: h.exchange })),
        }).lean()
      : [];

  const stockMap = new Map(stockDocs.map((s) => [`${s.symbol}:${s.exchange}`, s]));

  let totalCostBasisPaise = 0;
  let currentMarketValuePaise = 0;
  let totalUnrealizedPnLPaise = 0;

  const formattedHoldings = holdings.map((h) => {
    const stockDoc = stockMap.get(`${h.symbol}:${h.exchange}`) || null;
    const currentPricePaise = stockDoc?.currentPricePaise ?? h.averageBuyPricePaise;
    const { currentValuePaise, unrealizedPnLPaise } = calculateUnrealizedPnL({
      quantity: h.quantity,
      costBasisPaise: h.totalCostBasisPaise,
      currentPricePaise,
    });

    totalCostBasisPaise += h.totalCostBasisPaise;
    currentMarketValuePaise += currentValuePaise;
    totalUnrealizedPnLPaise += unrealizedPnLPaise;

    return h.toFrontendObject(stockDoc);
  });

  const availableBalancePaise = wallet?.availableBalancePaise ?? 0;
  const reservedBalancePaise = wallet?.reservedBalancePaise ?? 0;
  const realizedPnLPaise = wallet?.realizedPnLPaise ?? 0;
  const initialBalancePaise = wallet?.initialBalancePaise ?? 100000000;

  const totalPortfolioValuePaise =
    availableBalancePaise + reservedBalancePaise + currentMarketValuePaise;
  const overallPnLPaise = totalUnrealizedPnLPaise + realizedPnLPaise;
  const returnPercent = calcGrowthPercent(totalPortfolioValuePaise, initialBalancePaise);

  return {
    holdings: formattedHoldings,
    summary: {
      totalPortfolioValue: paiseToRupees(totalPortfolioValuePaise),
      totalInvestedAmount: paiseToRupees(totalCostBasisPaise),
      currentMarketValue: paiseToRupees(currentMarketValuePaise),
      availableBalance: paiseToRupees(availableBalancePaise),
      reservedBalance: paiseToRupees(reservedBalancePaise),
      unrealizedPnL: paiseToRupees(totalUnrealizedPnLPaise),
      realizedPnL: paiseToRupees(realizedPnLPaise),
      overallPnL: paiseToRupees(overallPnLPaise),
      returnPercent,
    },
  };
}

/**
 * Reconstructs approximate portfolio equity checkpoints from recorded Transaction ledger events
 * and appends the current market valuation. Historical trade checkpoints use execution prices
 * rather than full historical price snapshots and are explicitly marked approximate.
 */
export async function getPortfolioPerformanceForUser(userId, range = '3M') {
  const wallet = await Wallet.findOne({ userId }).lean();
  if (!wallet) {
    return {
      series: [],
      range,
      historyAvailable: false,
      isApproximate: false,
      valuationBasis: 'NO_TRADE_HISTORY',
      message: 'No virtual wallet history available.',
    };
  }

  const filter = {
    userId,
    type: { $in: ['BUY', 'SELL'] },
  };
  if (wallet.lastResetAt) {
    filter.createdAt = { $gt: wallet.lastResetAt };
  }

  const tradeTxns = await Transaction.find(filter).sort({ createdAt: 1 }).lean();

  if (tradeTxns.length === 0) {
    return {
      series: [],
      range,
      historyAvailable: false,
      isApproximate: false,
      valuationBasis: 'NO_TRADE_HISTORY',
      message:
        'No historical trades or portfolio snapshots recorded yet. Execute trades to view approximate performance history.',
    };
  }

  const { summary } = await getPortfolioForUser(userId);
  const initialBalancePaise = wallet.initialBalancePaise;
  const durationMs = RANGE_DURATION_MS[range] ?? RANGE_DURATION_MS['3M'];
  const windowStartMs = durationMs ? Date.now() - durationMs : null;

  let runningCashPaise = initialBalancePaise;
  const positions = new Map();

  const anchorDate = wallet.lastResetAt || wallet.createdAt || tradeTxns[0].createdAt;
  const series = [];

  if (!windowStartMs || new Date(anchorDate).getTime() >= windowStartMs) {
    series.push({
      label: 'Start',
      value: paiseToRupees(initialBalancePaise),
      growth: 0,
      isApproximate: false,
      valuationBasis: 'INITIAL_CAPITAL',
      timestamp: new Date(anchorDate).toISOString(),
    });
  }

  for (const txn of tradeTxns) {
    const key = `${txn.symbol}:${txn.exchange}`;
    const pos = positions.get(key) || { quantity: 0, lastPricePaise: txn.pricePaise };

    if (txn.type === 'BUY') {
      runningCashPaise -= txn.totalAmountPaise;
      pos.quantity += txn.quantity;
      pos.lastPricePaise = txn.pricePaise;
    } else if (txn.type === 'SELL') {
      runningCashPaise += txn.totalAmountPaise;
      pos.quantity = Math.max(0, pos.quantity - txn.quantity);
      pos.lastPricePaise = txn.pricePaise;
    }
    positions.set(key, pos);

    let holdingsValPaise = 0;
    for (const entry of positions.values()) {
      holdingsValPaise += entry.quantity * entry.lastPricePaise;
    }
    const equityPaise = runningCashPaise + holdingsValPaise;
    const txnTimeMs = new Date(txn.createdAt).getTime();

    if (!windowStartMs || txnTimeMs >= windowStartMs) {
      series.push({
        label: new Date(txn.createdAt).toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
        }),
        value: paiseToRupees(equityPaise),
        growth: calcGrowthPercent(equityPaise, initialBalancePaise),
        isApproximate: true,
        valuationBasis: 'TRANSACTION_EXECUTION_PRICE',
        timestamp: new Date(txn.createdAt).toISOString(),
      });
    }
  }

  series.push({
    label: 'Now',
    value: summary.totalPortfolioValue,
    growth: summary.returnPercent,
    isApproximate: false,
    valuationBasis: 'CURRENT_MARKET_PRICE',
    timestamp: new Date().toISOString(),
  });

  return {
    series,
    range,
    historyAvailable: true,
    isApproximate: true,
    valuationBasis: 'APPROXIMATE_TRANSACTION_RECONSTRUCTION',
    disclaimer:
      'Historical points are approximate reconstructions from recorded transaction execution prices; exact historical market snapshots are unavailable.',
  };
}
