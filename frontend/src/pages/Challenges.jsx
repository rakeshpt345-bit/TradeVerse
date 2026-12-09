import { Award, CheckCircle2, Flame, Gift, Trophy } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import Card from '../components/ui/Card';
import { usePortfolioMetrics } from '../hooks/usePortfolioMetrics';
import { MOCK_CHALLENGES } from '../services/mockData';
import { loadUserAccountData, saveUserAccountData } from '../utils/storage';

export default function Challenges() {
  const navigate = useNavigate();
  const userId = useSelector((state) => state.auth.user?.id);
  const orders = useSelector((state) => state.orders.items);
  const { enrichedHoldings } = usePortfolioMetrics();

  const [joinedIds, setJoinedIds] = useState(() => {
    if (!userId) return [];
    return loadUserAccountData(userId).joinedChallenges || [];
  });

  const completedLessonsCount = useMemo(() => {
    if (!userId) return 0;
    return (loadUserAccountData(userId).completedLessons || []).length;
  }, [userId]);

  const computedChallenges = useMemo(() => {
    const executedOrders = orders.filter((o) => o.status === 'EXECUTED');
    const profitableTrades = executedOrders.filter(
      (o) => Number(o.realizedPnL || 0) > 0
    ).length;
    const distinctSectors = new Set(enrichedHoldings.map((h) => h.sector)).size;
    const executedLimitOrders = executedOrders.filter(
      (o) => o.orderType === 'LIMIT'
    ).length;

    const progressMap = {
      'chl-weekly-5': Math.min(5, profitableTrades),
      'chl-diversify': Math.min(4, distinctSectors),
      'chl-limit-pro': Math.min(3, executedLimitOrders),
      'chl-learner': Math.min(4, completedLessonsCount),
      'chl-first-trade': Math.min(1, executedOrders.length),
    };

    return MOCK_CHALLENGES.map((chl) => {
      const progress = progressMap[chl.id] ?? 0;
      return {
        ...chl,
        progress,
        status: progress >= chl.target ? 'COMPLETED' : 'ACTIVE',
      };
    });
  }, [orders, enrichedHoldings, completedLessonsCount]);

  const joinChallenge = (id) => {
    setJoinedIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      if (userId) saveUserAccountData(userId, { joinedChallenges: next });
      return next;
    });
  };

  const completedList = computedChallenges.filter((c) => c.status === 'COMPLETED');
  const totalXp = completedList.reduce((sum, c) => sum + c.virtualXp, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Award className="w-6 h-6 text-amber-400" />
            <span>Virtual Trading Challenges</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Progress updates automatically from your simulated trades, holdings, and lessons.
          </p>
        </div>

        <Card className="px-4 py-3 flex items-center gap-4">
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-amber-400" />
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Virtual XP</p>
              <p className="font-mono-num font-bold text-sm text-slate-900 dark:text-white">
                {totalXp} XP
              </p>
            </div>
          </div>
          <span className="h-6 w-px bg-slate-200 dark:bg-slate-800" />
          <div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Badges Earned</p>
            <p className="font-mono-num font-bold text-sm text-emerald-500">
              {completedList.length} / {computedChallenges.length}
            </p>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {computedChallenges.map((chl) => {
          const pct = Math.min(100, Math.round((chl.progress / chl.target) * 100));
          const isCompleted = chl.status === 'COMPLETED';
          const isJoined = joinedIds.includes(chl.id) || isCompleted;

          return (
            <Card key={chl.id} hover className="p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-500/15 text-indigo-500 dark:text-indigo-300">
                    {chl.category}
                  </span>
                  <span className="text-[11px] font-mono-num text-slate-400">
                    {isCompleted ? 'Achieved' : chl.deadline}
                  </span>
                </div>

                <div className="flex items-start gap-3">
                  <div
                    className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 border ${
                      isCompleted
                        ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-500'
                        : 'bg-amber-500/15 border-amber-500/30 text-amber-400'
                    }`}
                  >
                    {isCompleted ? (
                      <CheckCircle2 className="w-5 h-5" />
                    ) : (
                      <Trophy className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
                      {chl.title}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                      {chl.description}
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-slate-500 dark:text-slate-400">Progress</span>
                    <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                      {chl.progress} / {chl.target} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        isCompleted
                          ? 'bg-emerald-500'
                          : 'bg-gradient-to-r from-emerald-400 to-teal-400'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-200/70 dark:border-slate-800/70">
                  <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                    <Gift className="w-4 h-4 text-indigo-400" />
                    <span className="font-semibold">{chl.rewardBadge}</span>
                    <span className="text-[11px] text-amber-400 font-mono-num">
                      +{chl.virtualXp} XP
                    </span>
                  </div>

                  {isCompleted ? (
                    <span className="text-xs font-bold text-emerald-500">Achieved ✓</span>
                  ) : isJoined ? (
                    <button
                      type="button"
                      onClick={() =>
                        navigate(chl.id === 'chl-learner' ? '/learning' : '/trade')
                      }
                      className="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500 text-emerald-500 hover:text-white text-xs font-bold transition-colors"
                    >
                      {chl.id === 'chl-learner' ? 'Open Lessons →' : 'Trade Now →'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => joinChallenge(chl.id)}
                      className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors"
                    >
                      Join Challenge
                    </button>
                  )}
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
