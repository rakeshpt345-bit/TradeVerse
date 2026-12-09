import { Gift, Trophy, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import Card from '../ui/Card';

export default function ChallengeWidgetCard() {
  const navigate = useNavigate();
  const orders = useSelector((state) => state.orders.items);
  const [dismissed, setDismissed] = useState(false);

  const profitableCount = useMemo(
    () =>
      Math.min(
        5,
        orders.filter((o) => o.status === 'EXECUTED' && Number(o.realizedPnL || 0) > 0).length
      ),
    [orders]
  );

  if (dismissed) {
    return (
      <Card className="p-4 sm:p-5 flex items-center justify-between h-full">
        <div>
          <p className="text-sm font-display font-bold text-slate-900 dark:text-white">
            Weekly Trading Challenges
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Track milestones and earn virtual badges.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/challenges')}
          className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors"
        >
          View Challenges →
        </button>
      </Card>
    );
  }

  const pct = Math.round((profitableCount / 5) * 100);

  return (
    <Card className="p-4 sm:p-5 flex flex-col justify-between h-full relative">
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Hide challenge widget"
        className="absolute top-3.5 right-3.5 p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white transition-colors"
      >
        <X className="w-4 h-4" />
      </button>

      <div className="flex items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
            <Trophy className="w-5 h-5 text-amber-400" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-display font-bold text-slate-900 dark:text-white">
              Trading Challenge
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Complete 5 profitable trades this week!
            </p>
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-3">
        <div className="flex-1">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <div className="h-2.5 flex-1 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden mr-3">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-400 transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="font-mono-num font-bold text-slate-700 dark:text-slate-200">
              {profitableCount} / 5
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:flex h-9 w-9 rounded-xl bg-indigo-500/15 border border-indigo-400/25 items-center justify-center">
            <Gift className="w-4 h-4 text-indigo-400" />
          </div>
          <button
            type="button"
            onClick={() => navigate('/challenges')}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white text-xs font-semibold shadow-md shadow-indigo-500/20 transition-all"
          >
            Join Challenge →
          </button>
        </div>
      </div>
    </Card>
  );
}
