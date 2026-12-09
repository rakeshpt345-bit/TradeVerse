import { ArrowUpRight, Briefcase, ReceiptText, TrendingUp, Wallet } from 'lucide-react';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import PriceDelta from '../components/common/PriceDelta';
import StockBadge from '../components/common/StockBadge';
import Card from '../components/ui/Card';
import { usePortfolioMetrics } from '../hooks/usePortfolioMetrics';
import {
  setSelectedExchange,
  setSelectedSymbol,
} from '../redux/features/marketSlice';
import { formatINR } from '../utils/formatters';

const PIE_COLORS = ['#10b981', '#38bdf8', '#6366f1', '#f59e0b', '#ec4899', '#14b8a6'];

export default function Portfolio() {
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const {
    enrichedHoldings,
    availableCash,
    reservedCash,
    investedAmount,
    holdingsCurrentValue,
    totalAccountValue,
    unrealizedPnL,
    realizedPnL,
    holdingsReturnPercent,
  } = usePortfolioMetrics();

  const allocationData = enrichedHoldings.map((h) => ({
    name: `${h.symbol} (${h.exchange})`,
    value: h.currentValue,
  }));

  const kpis = [
    {
      label: 'Total Portfolio Value',
      value: formatINR(totalAccountValue),
      sub: 'Virtual Cash + Holdings',
      icon: Briefcase,
      accent: 'text-slate-900 dark:text-white',
    },
    {
      label: 'Invested Amount',
      value: formatINR(investedAmount),
      sub: `Holdings Worth ${formatINR(holdingsCurrentValue)}`,
      icon: TrendingUp,
      accent: 'text-slate-900 dark:text-white',
    },
    {
      label: 'Available Virtual Cash',
      value: formatINR(availableCash),
      sub:
        reservedCash > 0
          ? `Reserved: ${formatINR(reservedCash)}`
          : 'Ready for paper trades',
      icon: Wallet,
      accent: 'text-emerald-500',
    },
    {
      label: 'Unrealized P&L',
      value: formatINR(unrealizedPnL, { showSign: true }),
      sub: `${holdingsReturnPercent >= 0 ? '+' : ''}${holdingsReturnPercent}% on holdings`,
      icon: TrendingUp,
      accent: unrealizedPnL >= 0 ? 'text-emerald-500' : 'text-rose-500',
    },
    {
      label: 'Realized P&L',
      value: formatINR(realizedPnL, { showSign: true }),
      sub: 'Booked virtual profits',
      icon: ReceiptText,
      accent: realizedPnL >= 0 ? 'text-emerald-500' : 'text-rose-500',
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white">
            Portfolio &amp; Holdings
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Track exchange-specific NSE &amp; BSE holdings, weighted average cost, and P&amp;L.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/orders')}
            className="px-3.5 py-2 rounded-xl tv-card text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500/40 transition-colors inline-flex items-center gap-1.5"
          >
            <ReceiptText className="w-4 h-4 text-sky-500" />
            Orders &amp; Transactions
          </button>
          <button
            type="button"
            onClick={() => navigate('/trade')}
            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold shadow-md shadow-emerald-500/20 transition-colors"
          >
            + New Trade
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label} className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {kpi.label}
                </span>
                <Icon className="w-4 h-4 text-slate-400" />
              </div>
              <p
                className={`mt-2 text-lg sm:text-xl font-display font-bold font-mono-num ${kpi.accent}`}
              >
                {kpi.value}
              </p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{kpi.sub}</p>
            </Card>
          );
        })}
      </div>

      {/* Holdings Table + Allocation Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <Card className="xl:col-span-8 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
              Open Equity Holdings ({enrichedHoldings.length})
            </h2>
            <span className="text-xs text-slate-400">NSE &amp; BSE tracked separately</span>
          </div>

          <div className="overflow-x-auto">
            {enrichedHoldings.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Your virtual portfolio has zero open holdings.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/markets')}
                  className="px-4 py-2 rounded-xl bg-emerald-500 text-white text-xs font-bold"
                >
                  Explore Stocks to Buy
                </button>
              </div>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-[#0b1222]/70 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Stock &amp; Exchange</th>
                    <th className="py-3 px-3 font-semibold text-right">Qty</th>
                    <th className="py-3 px-3 font-semibold text-right">Avg. Price</th>
                    <th className="py-3 px-3 font-semibold text-right">Current Price</th>
                    <th className="py-3 px-3 font-semibold text-right hidden md:table-cell">
                      Current Value
                    </th>
                    <th className="py-3 px-3 font-semibold text-right">Returns</th>
                    <th className="py-3 px-4 font-semibold text-right">Trade</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {enrichedHoldings.map((item) => (
                    <tr
                      key={item.key}
                      onClick={() => {
                        dispatch(setSelectedSymbol(item.symbol));
                        dispatch(setSelectedExchange(item.exchange));
                        navigate(`/stocks/${item.symbol}?exchange=${item.exchange}`);
                      }}
                      className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <StockBadge
                            symbol={item.symbol}
                            shortCode={item.shortCode}
                            badgeBg={item.badgeBg}
                            size="sm"
                          />
                          <div>
                            <div className="flex items-center gap-1.5">
                              <p className="font-bold text-slate-900 dark:text-white">
                                {item.symbol}
                              </p>
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300">
                                {item.exchange}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {item.sector}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono-num">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {item.quantity}
                        </span>
                        {item.reservedQuantity > 0 && (
                          <span className="block text-[10px] text-amber-500">
                            {item.availableQuantity} avail ({item.reservedQuantity} resv)
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono-num text-slate-600 dark:text-slate-300">
                        {formatINR(item.avgPrice)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono-num font-semibold text-slate-900 dark:text-white">
                        {formatINR(item.currentPrice)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono-num font-semibold hidden md:table-cell">
                        {formatINR(item.currentValue)}
                      </td>
                      <td className="py-3.5 px-3 text-right">
                        <PriceDelta
                          change={item.unrealizedPnL}
                          changePercent={item.unrealizedPnLPercent}
                          size="xs"
                          className="justify-end"
                        />
                      </td>
                      <td
                        className="py-3.5 px-4 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                `/trade?symbol=${item.symbol}&exchange=${item.exchange}&side=BUY`
                              )
                            }
                            className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500 text-emerald-600 dark:text-emerald-400 hover:text-white text-xs font-bold transition-colors"
                          >
                            Buy
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                `/trade?symbol=${item.symbol}&exchange=${item.exchange}&side=SELL`
                              )
                            }
                            className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500 text-rose-600 dark:text-rose-400 hover:text-white text-xs font-bold transition-colors"
                          >
                            Sell
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </Card>

        {/* Allocation Donut */}
        <Card className="xl:col-span-4 p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
              Holdings Allocation
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Distribution across your active virtual positions
            </p>
          </div>

          {allocationData.length > 0 ? (
            <>
              <div className="h-56 my-2">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={allocationData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={84}
                      paddingAngle={3}
                    >
                      {allocationData.map((entry, idx) => (
                        <Cell
                          key={entry.name}
                          fill={PIE_COLORS[idx % PIE_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        border: '1px solid rgba(148,163,184,0.25)',
                        borderRadius: '10px',
                        fontSize: '12px',
                        color: '#fff',
                      }}
                      formatter={(val) => formatINR(val)}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2">
                {enrichedHoldings.map((item, idx) => {
                  const pct =
                    holdingsCurrentValue > 0
                      ? ((item.currentValue / holdingsCurrentValue) * 100).toFixed(1)
                      : '0.0';
                  return (
                    <div
                      key={item.key}
                      className="flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                        />
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {item.symbol} ({item.exchange})
                        </span>
                      </div>
                      <span className="font-mono-num text-slate-500 dark:text-slate-400">
                        {pct}% ({formatINR(item.currentValue, { decimals: 0 })})
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="py-16 text-center text-xs text-slate-500">
              Allocation chart appears once you hold virtual stocks.
            </div>
          )}

          <button
            type="button"
            onClick={() => navigate('/markets')}
            className="mt-4 w-full py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 hover:bg-emerald-500/15 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1 transition-colors"
          >
            <span>Diversify Portfolio</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </Card>
      </div>
    </div>
  );
}
