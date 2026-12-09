import { useMemo } from 'react';
import { useSelector } from 'react-redux';
import { getStockPrice } from '../services/mockData';
import {
  addMoney,
  createHoldingKey,
  mulMoney,
  roundMoney,
  subMoney,
} from '../utils/money';

export function usePortfolioMetrics() {
  const holdings = useSelector((state) => state.portfolio.holdings);
  const stocks = useSelector((state) => state.market.stocks);
  const wallet = useSelector((state) => state.wallet);

  return useMemo(() => {
    const enrichedHoldings = holdings.map((holding) => {
      const liveStock = stocks.find((s) => s.symbol === holding.symbol);
      const exchange = holding.exchange || 'NSE';
      const currentPrice = liveStock
        ? getStockPrice(liveStock, exchange)
        : holding.avgPrice;
      const reservedQuantity = holding.reservedQuantity || 0;
      const availableQuantity = Math.max(0, holding.quantity - reservedQuantity);
      const invested = mulMoney(holding.avgPrice, holding.quantity);
      const currentValue = mulMoney(currentPrice, holding.quantity);
      const unrealizedPnL = subMoney(currentValue, invested);
      const unrealizedPnLPercent =
        invested > 0 ? roundMoney((unrealizedPnL / invested) * 100) : 0;

      return {
        ...holding,
        key: holding.key || createHoldingKey(holding.symbol, exchange),
        exchange,
        reservedQuantity,
        availableQuantity,
        currentPrice,
        dayChangePercent: liveStock?.changePercent ?? 0,
        sector: liveStock?.sector ?? 'Equity',
        badgeBg: liveStock?.badgeBg ?? '#10b981',
        shortCode: liveStock?.shortCode ?? holding.symbol.slice(0, 3),
        invested,
        currentValue,
        unrealizedPnL,
        unrealizedPnLPercent,
      };
    });

    const investedAmount = roundMoney(
      enrichedHoldings.reduce((sum, item) => addMoney(sum, item.invested), 0)
    );
    const holdingsCurrentValue = roundMoney(
      enrichedHoldings.reduce((sum, item) => addMoney(sum, item.currentValue), 0)
    );

    const availableCash = roundMoney(wallet.availableBalance);
    const reservedCash = roundMoney(wallet.reservedBalance);
    const totalWalletCash = addMoney(availableCash, reservedCash);
    const totalAccountValue = addMoney(totalWalletCash, holdingsCurrentValue);
    const unrealizedPnL = subMoney(holdingsCurrentValue, investedAmount);
    const realizedPnL = roundMoney(wallet.realizedPnL || 0);
    const totalPnL = addMoney(unrealizedPnL, realizedPnL);

    const initialBalance = roundMoney(wallet.initialBalance || 1000000);
    const totalReturnPercent =
      initialBalance > 0
        ? roundMoney(((totalAccountValue - initialBalance) / initialBalance) * 100)
        : 0;
    const holdingsReturnPercent =
      investedAmount > 0 ? roundMoney((unrealizedPnL / investedAmount) * 100) : 0;

    return {
      enrichedHoldings,
      availableCash,
      reservedCash,
      totalWalletCash,
      initialBalance,
      investedAmount,
      holdingsCurrentValue,
      totalAccountValue,
      unrealizedPnL,
      realizedPnL,
      totalPnL,
      totalReturnPercent,
      holdingsReturnPercent,
    };
  }, [holdings, stocks, wallet]);
}
