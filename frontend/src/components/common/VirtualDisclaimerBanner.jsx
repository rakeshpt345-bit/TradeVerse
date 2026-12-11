import { ShieldCheck } from 'lucide-react';
import { useSelector } from 'react-redux';
import { formatTimestamp } from '../../utils/formatters';

export default function VirtualDisclaimerBanner({ compact = false }) {
  const { dataSource, lastUpdated, liveSimulation } = useSelector((state) => state.market);

  if (compact) {
    return (
      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
        <span>Virtual Trading – No Real Money</span>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-slate-50/80 dark:bg-slate-900/50 text-xs text-slate-600 dark:text-slate-400">
      <div className="flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
        <span className="font-semibold text-slate-800 dark:text-slate-200">
          Virtual Trading – No Real Money
        </span>
        <span className="hidden sm:inline text-slate-400">•</span>
        <span className="hidden sm:inline">
          Educational paper trading only. No real deposits, payouts, or live exchange orders.
        </span>
      </div>
      <div className="flex items-center gap-2 text-[11px] font-mono-num">
        <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-[#00B386] font-bold">
          SYNTHETIC DATA • SIMULATED MARKET
        </span>
        <span>
          Source: {dataSource} {liveSimulation ? '(Sim Auto-Tick On)' : '(Static Snapshot)'}
        </span>
        <span>•</span>
        <span>Updated: {formatTimestamp(lastUpdated)}</span>
      </div>
    </div>
  );
}
