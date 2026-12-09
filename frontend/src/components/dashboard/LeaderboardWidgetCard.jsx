import { Award, Trophy } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { MOCK_LEADERBOARD } from '../../services/mockData';
import { formatINR } from '../../utils/formatters';
import Card from '../ui/Card';

const RANK_COLORS = {
  1: 'text-amber-400',
  2: 'text-slate-300',
  3: 'text-amber-600',
};

export default function LeaderboardWidgetCard() {
  const navigate = useNavigate();
  const topTraders = MOCK_LEADERBOARD.weekly
    .filter((t) => !t.isCurrentUser)
    .slice(0, 3);

  return (
    <Card className="p-4 sm:p-5 flex flex-col justify-between h-full">
      <div className="flex items-center justify-between mb-2.5">
        <div className="flex items-center gap-2">
          <Trophy className="w-4 h-4 text-amber-400" />
          <h3 className="text-sm sm:text-base font-display font-bold text-slate-900 dark:text-white">
            Leaderboard
          </h3>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-400">
            Demo
          </span>
        </div>
        <button
          type="button"
          onClick={() => navigate('/leaderboard')}
          className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
        >
          See All →
        </button>
      </div>

      <table className="w-full text-left text-xs">
        <thead>
          <tr className="text-slate-400 border-b border-slate-100 dark:border-slate-800/70">
            <th className="pb-1.5 font-medium">#</th>
            <th className="pb-1.5 font-medium">User</th>
            <th className="pb-1.5 font-medium text-right">Portfolio Value</th>
            <th className="pb-1.5 font-medium text-right">Return</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
          {topTraders.map((trader) => (
            <tr key={trader.username} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
              <td className="py-1.5 font-bold font-mono-num text-amber-400">{trader.rank}</td>
              <td className="py-1.5">
                <div className="flex items-center gap-1.5">
                  <Award className={`w-3.5 h-3.5 ${RANK_COLORS[trader.rank] || 'text-slate-400'}`} />
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    {trader.username}
                  </span>
                </div>
              </td>
              <td className="py-1.5 text-right font-mono-num font-medium text-slate-800 dark:text-slate-200">
                {formatINR(trader.portfolioValue, { decimals: 0 })}
              </td>
              <td className="py-1.5 text-right font-mono-num font-semibold text-emerald-500">
                +{trader.returnPercent.toFixed(2)}%
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
