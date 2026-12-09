import { Award, Medal, Trophy } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import Card from '../components/ui/Card';
import { usePortfolioMetrics } from '../hooks/usePortfolioMetrics';
import { MOCK_LEADERBOARD } from '../services/mockData';
import { formatINR } from '../utils/formatters';

export default function Leaderboard() {
  const [period, setPeriod] = useState('weekly');
  const user = useSelector((state) => state.auth.user);
  const orders = useSelector((state) => state.orders.items);
  const { totalAccountValue, totalReturnPercent } = usePortfolioMetrics();

  const rows = useMemo(() => {
    const base = (MOCK_LEADERBOARD[period] || MOCK_LEADERBOARD.weekly).filter(
      (t) => !t.isCurrentUser
    );
    const executed = orders.filter((o) => o.status === 'EXECUTED');
    const wins = executed.filter((o) => Number(o.realizedPnL || 0) > 0).length;
    const closedCount = executed.filter((o) => o.side === 'SELL').length;
    const winRate = closedCount > 0 ? Math.round((wins / closedCount) * 100) : 0;

    const currentUserEntry = {
      username: `${user?.name || 'You'} (You)`,
      fullName: user?.email || 'Your Simulated Account',
      badge: 'Learner',
      portfolioValue: totalAccountValue,
      returnPercent: totalReturnPercent,
      winRate,
      tradesCount: executed.length,
      isCurrentUser: true,
    };

    return [...base, currentUserEntry]
      .sort((a, b) => b.returnPercent - a.returnPercent)
      .map((item, idx) => ({ ...item, rank: idx + 1 }));
  }, [period, user, orders, totalAccountValue, totalReturnPercent]);

  const podium = rows.slice(0, 3);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Trophy className="w-6 h-6 text-amber-400" />
            <span>Virtual Traders Leaderboard</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Simulated Demo Standings comparing your live virtual return against demo trader
            benchmarks.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#111b30] border border-slate-200 dark:border-slate-800">
          {[
            { id: 'weekly', label: 'Weekly' },
            { id: 'monthly', label: 'Monthly' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPeriod(tab.id)}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                period === tab.id
                  ? 'bg-emerald-500 text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Top 3 Podium */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {podium.map((trader, idx) => {
          const medalStyles = [
            'from-amber-500/20 border-amber-400/40 text-amber-400',
            'from-slate-400/20 border-slate-400/40 text-slate-300',
            'from-orange-500/20 border-orange-400/40 text-orange-400',
          ];
          return (
            <Card
              key={trader.username}
              className={`p-5 bg-gradient-to-br ${medalStyles[idx]} to-transparent`}
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider">
                  <Medal className="w-4 h-4" />
                  Rank #{trader.rank}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                    trader.returnPercent >= 0
                      ? 'bg-emerald-500/15 text-emerald-500'
                      : 'bg-rose-500/15 text-rose-500'
                  }`}
                >
                  {trader.returnPercent >= 0 ? '+' : ''}
                  {trader.returnPercent.toFixed(2)}%
                </span>
              </div>
              <p className="mt-3 text-lg font-display font-bold text-slate-900 dark:text-white">
                {trader.username}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{trader.fullName}</p>
              <div className="mt-4 pt-3 border-t border-slate-200/60 dark:border-slate-800/70 flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400">Virtual Equity</span>
                <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                  {formatINR(trader.portfolioValue, { decimals: 0 })}
                </span>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Full Rankings Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-[#0b1222]/80 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-3.5 px-4 font-semibold">Rank</th>
                <th className="py-3.5 px-3 font-semibold">Trader</th>
                <th className="py-3.5 px-3 font-semibold text-right">Portfolio Value</th>
                <th className="py-3.5 px-3 font-semibold text-right">Return</th>
                <th className="py-3.5 px-3 font-semibold text-right hidden sm:table-cell">
                  Win Rate
                </th>
                <th className="py-3.5 px-4 font-semibold text-right hidden md:table-cell">
                  Trades
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {rows.map((trader) => (
                <tr
                  key={trader.username}
                  className={
                    trader.isCurrentUser
                      ? 'bg-emerald-500/8'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }
                >
                  <td className="py-3.5 px-4 font-mono-num font-bold text-amber-400">
                    #{trader.rank}
                  </td>
                  <td className="py-3.5 px-3">
                    <div className="flex items-center gap-2.5">
                      <Award className="w-4 h-4 text-emerald-500 shrink-0" />
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">
                          {trader.username}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {trader.fullName}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono-num font-bold text-slate-900 dark:text-white">
                    {formatINR(trader.portfolioValue, { decimals: 0 })}
                  </td>
                  <td
                    className={`py-3.5 px-3 text-right font-mono-num font-bold ${
                      trader.returnPercent >= 0 ? 'text-emerald-500' : 'text-rose-500'
                    }`}
                  >
                    {trader.returnPercent >= 0 ? '+' : ''}
                    {trader.returnPercent.toFixed(2)}%
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono-num text-slate-600 dark:text-slate-300 hidden sm:table-cell">
                    {trader.winRate}%
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono-num text-slate-600 dark:text-slate-300 hidden md:table-cell">
                    {trader.tradesCount}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
