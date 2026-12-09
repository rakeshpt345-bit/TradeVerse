import { BarChart3 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Area, AreaChart, ResponsiveContainer, Tooltip } from 'recharts';
import { usePortfolioMetrics } from '../../hooks/usePortfolioMetrics';
import { formatINR } from '../../utils/formatters';
import { roundMoney } from '../../utils/money';
import Card from '../ui/Card';

const RANGES = ['1W', '1M', '3M', '1Y'];

export default function PerformanceAnalyticsCard() {
  const [range, setRange] = useState('3M');
  const { initialBalance, totalAccountValue, totalReturnPercent } = usePortfolioMetrics();

  const series = useMemo(() => {
    const labelsMap = {
      '1W': ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Today'],
      '1M': ['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4', 'Today'],
      '3M': ['M1', 'M2', 'M3', 'Today'],
      '1Y': ['Q1', 'Q2', 'Q3', 'Now'],
    };
    const labels = labelsMap[range] || labelsMap['3M'];
    const diff = totalAccountValue - initialBalance;
    return labels.map((label, idx) => {
      const progress = labels.length > 1 ? idx / (labels.length - 1) : 1;
      return {
        label,
        value: roundMoney(initialBalance + diff * progress),
      };
    });
  }, [range, initialBalance, totalAccountValue]);

  const isPositive = totalReturnPercent >= 0;
  const strokeColor = isPositive ? '#10b981' : '#ef4444';

  return (
    <Card className="p-4 sm:p-5 flex flex-col justify-between h-full">
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-sky-400" />
          <h3 className="text-sm sm:text-base font-display font-bold text-slate-900 dark:text-white">
            Performance Analytics
          </h3>
        </div>

        <div className="flex items-center gap-1">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-colors ${
                range === r
                  ? 'bg-emerald-500/20 text-emerald-500 dark:text-emerald-400 border border-emerald-500/35'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-end justify-between gap-4 mt-1">
        <div>
          <p
            className={`text-2xl font-display font-extrabold font-mono-num ${
              isPositive ? 'text-emerald-500' : 'text-rose-500'
            }`}
          >
            {isPositive ? '+' : ''}
            {totalReturnPercent.toFixed(2)}%
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Total Growth</p>
        </div>

        <div className="flex-1 h-20 min-w-[140px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={series} margin={{ top: 6, right: 4, left: 4, bottom: 2 }}>
              <defs>
                <linearGradient id="perfGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={strokeColor} stopOpacity={0.35} />
                  <stop offset="95%" stopColor={strokeColor} stopOpacity={0} />
                </linearGradient>
              </defs>
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  border: '1px solid rgba(148,163,184,0.2)',
                  borderRadius: '10px',
                  fontSize: '11px',
                  color: '#f8fafc',
                }}
                formatter={(val) => [formatINR(val), 'Equity']}
              />
              <Area
                type="monotone"
                dataKey="value"
                stroke={strokeColor}
                strokeWidth={2.5}
                fill="url(#perfGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </Card>
  );
}
