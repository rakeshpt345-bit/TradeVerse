import { Activity, CheckCircle2, Moon, RotateCcw, ShieldCheck, Sun } from 'lucide-react';
import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import Card from '../components/ui/Card';
import { useTheme } from '../context/themeStore';
import { updateUserProfile } from '../redux/features/authSlice';
import {
  setSelectedExchange,
  toggleLiveSimulation,
} from '../redux/features/marketSlice';
import { resetPaperTradingAccount } from '../redux/features/ordersSlice';

export default function Settings() {
  const dispatch = useDispatch();
  const { theme, setTheme } = useTheme();
  const { user } = useSelector((state) => state.auth);
  const { selectedExchange, liveSimulation } = useSelector((state) => state.market);
  const [resetDone, setResetDone] = useState(false);

  const handleResetVirtualAccount = async () => {
    await dispatch(resetPaperTradingAccount());
    setResetDone(true);
    setTimeout(() => setResetDone(false), 3000);
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white">
          Platform Settings
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          Customize your TradeVerse theme, default exchange, and simulated trading environment.
        </p>
      </div>

      {/* Appearance */}
      <Card className="p-6 space-y-4">
        <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
          Theme Preferences
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Your theme preference is automatically saved in browser localStorage.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`p-4 rounded-2xl border text-left flex items-center gap-3 transition-all ${
              theme === 'dark'
                ? 'border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500/30'
                : 'border-slate-200 dark:border-slate-800 hover:border-slate-400'
            }`}
          >
            <div className="h-10 w-10 rounded-xl bg-[#0b1222] text-emerald-400 flex items-center justify-center border border-slate-700">
              <Moon className="w-5 h-5" />
            </div>
            <div>
              <p className="font-bold text-sm text-slate-900 dark:text-white">
                Dark Navy Fintech
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                High-contrast trading workspace
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`p-4 rounded-2xl border text-left flex items-center gap-3 transition-all ${
              theme === 'light'
                ? 'border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500/30'
                : 'border-slate-200 dark:border-slate-800 hover:border-slate-400'
            }`}
          >
            <div className="h-10 w-10 rounded-xl bg-slate-100 text-amber-500 flex items-center justify-center border border-slate-200">
              <Sun className="w-5 h-5" />
            </div>
            <div>
              <p className="font-bold text-sm text-slate-900 dark:text-white">
                Crisp Light Mode (Default)
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Clean daylight readability
              </p>
            </div>
          </button>
        </div>
      </Card>

      {/* Trading Preferences */}
      <Card className="p-6 space-y-4">
        <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
          Trading &amp; Market Preferences
        </h2>

        <div className="flex flex-wrap items-center justify-between gap-3 py-2 border-b border-slate-200/70 dark:border-slate-800/70">
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Preferred Stock Exchange
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Default exchange pre-selected on charts and order tickets
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0b1222] border border-slate-200 dark:border-slate-800">
            {['NSE', 'BSE'].map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => {
                  dispatch(setSelectedExchange(ex));
                  dispatch(updateUserProfile({ preferredExchange: ex }));
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold ${
                  selectedExchange === ex
                    ? 'bg-emerald-500 text-white'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {ex}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 py-2 border-b border-slate-200/70 dark:border-slate-800/70">
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-emerald-500" />
              Simulated Price Tick Stream
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Periodically simulate small price movements and evaluate pending limit orders
            </p>
          </div>
          <button
            type="button"
            onClick={() => dispatch(toggleLiveSimulation())}
            className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-colors ${
              liveSimulation
                ? 'bg-emerald-500 text-white'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {liveSimulation ? 'Enabled' : 'Disabled'}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 py-2">
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Trade Execution Notifications
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Show order alerts in the header notification bell
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              dispatch(
                updateUserProfile({
                  notificationsEnabled: !user?.notificationsEnabled,
                })
              )
            }
            className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-colors ${
              user?.notificationsEnabled
                ? 'bg-emerald-500 text-white'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {user?.notificationsEnabled ? 'On' : 'Off'}
          </button>
        </div>
      </Card>

      {/* Virtual Account Reset */}
      <Card className="p-6 space-y-4 border-amber-500/25">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              Reset Virtual Paper Account
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Restore your virtual wallet back to ₹10,00,000, clear reserved balances, open
              holdings, order book, and transaction history.
            </p>
          </div>

          <button
            type="button"
            onClick={handleResetVirtualAccount}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500 text-amber-500 hover:text-white border border-amber-500/35 text-xs font-bold transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            Reset to ₹10,00,000
          </button>
        </div>

        {resetDone && (
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-500">
            <CheckCircle2 className="w-4 h-4" />
            Virtual wallet restored to ₹10,00,000 and account state cleared!
          </div>
        )}
      </Card>
    </div>
  );
}
