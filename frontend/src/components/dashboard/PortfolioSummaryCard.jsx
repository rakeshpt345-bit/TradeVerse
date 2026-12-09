import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { usePortfolioMetrics } from '../../hooks/usePortfolioMetrics';
import {
  setSelectedExchange,
  setSelectedSymbol,
} from '../../redux/features/marketSlice';
import { formatINR } from '../../utils/formatters';
import PriceDelta from '../common/PriceDelta';
import Card from '../ui/Card';

export default function PortfolioSummaryCard() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const {
    enrichedHoldings,
    totalAccountValue,
    investedAmount,
    realizedPnL,
    totalPnL,
    totalReturnPercent,
  } = usePortfolioMetrics();

  return (
    <Card className="p-4 sm:p-5 flex flex-col justify-between h-full">
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
            Your Portfolio
          </h3>
          <button
            type="button"
            onClick={() => navigate('/portfolio')}
            className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
          >
            View Details →
          </button>
        </div>

        {/* KPI Row */}
        <div className="grid grid-cols-3 gap-2 pb-3 border-b border-slate-200/80 dark:border-slate-800/80">
          <div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Portfolio Value</p>
            <p className="text-sm sm:text-base font-display font-bold font-mono-num text-slate-900 dark:text-white mt-0.5">
              {formatINR(totalAccountValue, { decimals: 0 })}
            </p>
            <PriceDelta
              change={totalPnL}
              changePercent={totalReturnPercent}
              size="xs"
              className="mt-0.5"
            />
          </div>

          <div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Invested Amount</p>
            <p className="text-sm sm:text-base font-display font-bold font-mono-num text-slate-900 dark:text-white mt-0.5">
              {formatINR(investedAmount, { decimals: 0 })}
            </p>
          </div>

          <div className="text-right">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Realized P&amp;L</p>
            <p
              className={`text-sm sm:text-base font-display font-bold font-mono-num mt-0.5 ${
                realizedPnL >= 0 ? 'text-emerald-500' : 'text-rose-500'
              }`}
            >
              {formatINR(realizedPnL, { decimals: 0, showSign: true })}
            </p>
          </div>
        </div>
      </div>

      {/* Compact Holdings Table */}
      <div className="mt-3 overflow-x-auto">
        {enrichedHoldings.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            No open holdings yet. Place a paper Buy order to start your portfolio.
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="text-slate-400 border-b border-slate-100 dark:border-slate-800/70">
                <th className="pb-2 font-medium">Stock</th>
                <th className="pb-2 font-medium text-right">Qty</th>
                <th className="pb-2 font-medium text-right">Avg. Price</th>
                <th className="pb-2 font-medium text-right">LTP</th>
                <th className="pb-2 font-medium text-right">P&amp;L</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
              {enrichedHoldings.slice(0, 3).map((item) => {
                const isPos = item.unrealizedPnL >= 0;
                return (
                  <tr
                    key={item.key}
                    onClick={() => {
                      dispatch(setSelectedSymbol(item.symbol));
                      dispatch(setSelectedExchange(item.exchange));
                    }}
                    className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2 font-semibold text-slate-800 dark:text-slate-100">
                      <span>{item.symbol}</span>
                      <span className="ml-1 text-[9px] px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-400">
                        {item.exchange}
                      </span>
                    </td>
                    <td className="py-2 text-right font-mono-num text-slate-600 dark:text-slate-300">
                      {item.quantity}
                    </td>
                    <td className="py-2 text-right font-mono-num text-slate-600 dark:text-slate-300">
                      {formatINR(item.avgPrice)}
                    </td>
                    <td className="py-2 text-right font-mono-num text-slate-900 dark:text-white font-medium">
                      {formatINR(item.currentPrice)}
                    </td>
                    <td
                      className={`py-2 text-right font-mono-num font-semibold ${
                        isPos ? 'text-emerald-500' : 'text-rose-500'
                      }`}
                    >
                      {isPos ? '▲' : '▼'} {formatINR(item.unrealizedPnL, { showSign: true })}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </Card>
  );
}
