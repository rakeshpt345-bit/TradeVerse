import { CheckCircle2, LogOut, Mail, ShieldCheck, User, Wallet } from 'lucide-react';
import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import Card from '../components/ui/Card';
import { usePortfolioMetrics } from '../hooks/usePortfolioMetrics';
import { logoutUserThunk, updateUserProfile } from '../redux/features/authSlice';
import { formatINR } from '../utils/formatters';

export default function Profile() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user, loading, authMode } = useSelector((state) => state.auth);
  const orders = useSelector((state) => state.orders.items);
  const {
    totalAccountValue,
    availableCash,
    reservedCash,
    realizedPnL,
    totalReturnPercent,
  } = usePortfolioMetrics();

  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [experienceLevel, setExperienceLevel] = useState(
    user?.experienceLevel || 'Beginner Learner'
  );
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    await dispatch(updateUserProfile({ name, email, experienceLevel }));
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleLogout = async () => {
    await dispatch(logoutUserThunk());
    navigate('/login', { replace: true });
  };

  return (
    <div className="space-y-5 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white">
            Learner Profile
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Manage your TradeVerse account identity and review your simulated trading summary.
          </p>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500 text-rose-500 hover:text-white text-xs font-bold transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-5 p-6 space-y-5">
          <div className="flex items-center gap-4">
            <div className="h-16 w-16 rounded-2xl bg-[#00B386] text-white font-display font-extrabold text-2xl flex items-center justify-center shadow-sm">
              {user?.initials || 'U'}
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white truncate">
                {user?.name}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate">
                <Mail className="w-3.5 h-3.5 shrink-0" />
                {user?.email}
              </p>
              <span className="mt-1.5 inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-500">
                {user?.experienceLevel}
              </span>
            </div>
          </div>

          <div className="space-y-2.5 pt-4 border-t border-slate-200 dark:border-slate-800 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">Session Mode</span>
              <span className="font-semibold text-emerald-500 inline-flex items-center gap-1">
                <ShieldCheck className="w-4 h-4" />
                {authMode === 'JWT_BACKEND' ? 'Authenticated Backend' : 'Standalone Demo'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">Total Account Equity</span>
              <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                {formatINR(totalAccountValue)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">Available Virtual Cash</span>
              <span className="font-mono-num font-semibold text-emerald-500">
                {formatINR(availableCash)}
              </span>
            </div>
            {reservedCash > 0 && (
              <div className="flex justify-between text-xs text-amber-500">
                <span>Reserved in Pending Buy Orders</span>
                <span className="font-mono-num font-semibold">{formatINR(reservedCash)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">Realized P&amp;L</span>
              <span
                className={`font-mono-num font-semibold ${
                  realizedPnL >= 0 ? 'text-emerald-500' : 'text-rose-500'
                }`}
              >
                {formatINR(realizedPnL, { showSign: true })}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">Overall Return</span>
              <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                {totalReturnPercent >= 0 ? '+' : ''}
                {totalReturnPercent}%
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">Orders Logged</span>
              <span className="font-mono-num font-semibold">{orders.length}</span>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex items-start gap-2">
            <Wallet className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <span>
              Every new TradeVerse learner receives ₹10,00,000 in virtual capital. No real money
              deposits or withdrawals exist.
            </span>
          </div>
        </Card>

        <Card className="lg:col-span-7 p-6">
          <h2 className="text-base font-display font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-4">
            <User className="w-4 h-4 text-sky-500" />
            Account Information
          </h2>

          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label
                htmlFor="profile-name"
                className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
              >
                Full Name
              </label>
              <input
                id="profile-name"
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0b1222] border border-slate-200 dark:border-slate-700/80 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
            </div>

            <div>
              <label
                htmlFor="profile-email"
                className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
              >
                Email Address
              </label>
              <input
                id="profile-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0b1222] border border-slate-200 dark:border-slate-700/80 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
            </div>

            <div>
              <label
                htmlFor="profile-level"
                className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
              >
                Trading Experience Level
              </label>
              <select
                id="profile-level"
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0b1222] border border-slate-200 dark:border-slate-700/80 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              >
                <option value="Beginner Learner">Beginner Learner</option>
                <option value="Intermediate Learner">Intermediate Learner</option>
                <option value="Strategy Practitioner">Strategy Practitioner</option>
              </select>
            </div>

            <div className="pt-2 flex items-center justify-between gap-3">
              {savedNotice ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-500">
                  <CheckCircle2 className="w-4 h-4" />
                  Profile updated!
                </span>
              ) : (
                <span />
              )}

              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-bold shadow-md shadow-emerald-500/20 transition-colors"
              >
                {loading ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}
