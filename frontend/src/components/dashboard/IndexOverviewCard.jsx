import { useNavigate } from 'react-router-dom';
import { Area, AreaChart, ResponsiveContainer } from 'recharts';
import { resolveIndexId } from '../../services/marketService';
import { formatNumber } from '../../utils/formatters';
import PriceDelta from '../common/PriceDelta';
import Card from '../ui/Card';

export default function IndexOverviewCard({ index }) {
  const navigate = useNavigate();
  const isPositive = index.change >= 0;
  const strokeColor = isPositive ? '#00B386' : '#ef4444';
  const gradientId = `grad-${index.id}`;
  const chartData = (index.sparkline || []).map((val, idx) => ({ idx, val }));
  const targetId = index.id || resolveIndexId(index.name);

  const openDetails = () => {
    navigate(`/indices/${encodeURIComponent(targetId)}`);
  };

  return (
    <Card hover className="p-0 overflow-hidden">
      <div
        role="button"
        tabIndex={0}
        onClick={openDetails}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openDetails();
          }
        }}
        aria-label={`Open ${index.name} (${index.exchange}) index details`}
        className="w-full p-4 sm:p-5 flex items-center justify-between gap-3 cursor-pointer text-left focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#00B386]/40"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {index.name}
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-medium">
              {index.exchange}
            </span>
          </div>
          <p className="mt-1.5 text-xl sm:text-2xl font-display font-bold font-mono-num text-slate-900 dark:text-white">
            {formatNumber(index.value, 2)}
          </p>
          <div className="mt-1">
            <PriceDelta
              change={index.change}
              changePercent={index.changePercent}
              isCurrency={false}
              size="xs"
            />
          </div>
        </div>

        <div className="w-24 sm:w-28 h-14 shrink-0">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 4, right: 2, left: 2, bottom: 2 }}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={strokeColor} stopOpacity={0.35} />
                  <stop offset="95%" stopColor={strokeColor} stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <Area
                type="monotone"
                dataKey="val"
                stroke={strokeColor}
                strokeWidth={2}
                fill={`url(#${gradientId})`}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </Card>
  );
}
