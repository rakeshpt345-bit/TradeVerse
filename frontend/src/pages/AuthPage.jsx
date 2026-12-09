import {
  AlertCircle,
  ArrowRight,
  Award,
  Eye,
  EyeOff,
  GraduationCap,
  Lock,
  LogIn,
  Mail,
  Moon,
  Sparkles,
  Sun,
  TrendingUp,
  User,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import TradeVerseLogo from '../components/common/TradeVerseLogo';
import { useTheme } from '../context/themeStore';
import {
  clearAuthError,
  loginQuickDemo,
  loginUser,
  registerUser,
} from '../redux/features/authSlice';
import { USE_MOCK_DATA } from '../services/apiClient';

function MarketGrowthIllustration() {
  return (
    <svg
      viewBox="0 0 420 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full max-w-[380px] h-auto select-none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="tvBarGrad1" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
        <linearGradient id="tvBarGrad2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>
        <linearGradient id="tvWaveGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#00B386" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#A7F3D0" stopOpacity="0.04" />
        </linearGradient>
      </defs>

      {/* Soft backdrop glow */}
      <path
        d="M10 175C95 140 165 110 250 118C320 125 365 85 410 55V195H10V175Z"
        fill="url(#tvWaveGrad)"
      />

      {/* Subtle candlestick silhouette */}
      {[
        { x: 42, y: 120, h: 28, wick: 44 },
        { x: 68, y: 108, h: 36, wick: 52 },
        { x: 94, y: 116, h: 24, wick: 42 },
        { x: 120, y: 94, h: 40, wick: 58 },
        { x: 146, y: 88, h: 34, wick: 50 },
      ].map((c) => (
        <g key={c.x} opacity="0.22">
          <line
            x1={c.x + 5}
            y1={c.y - 8}
            x2={c.x + 5}
            y2={c.y + c.wick - 8}
            stroke="#059669"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <rect x={c.x} y={c.y} width="10" height={c.h} rx="2.5" fill="#10B981" />
        </g>
      ))}

      {/* Ascending fintech pillars */}
      <rect x="180" y="136" width="28" height="44" rx="6" fill="url(#tvBarGrad1)" opacity="0.82" />
      <rect x="220" y="114" width="28" height="66" rx="6" fill="url(#tvBarGrad1)" opacity="0.9" />
      <rect x="260" y="88" width="28" height="92" rx="6" fill="url(#tvBarGrad2)" opacity="0.95" />
      <rect x="300" y="58" width="28" height="122" rx="6" fill="url(#tvBarGrad2)" />
      <rect x="340" y="34" width="30" height="146" rx="6" fill="#00B386" />

      {/* Upward curved momentum arrow */}
      <path
        d="M150 132C210 116 268 78 326 22"
        stroke="#00B386"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path
        d="M306 20H328V42"
        stroke="#00B386"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function AuthPage({ initialMode = 'login' }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { theme, toggleTheme } = useTheme();
  const { isAuthenticated, loading, error } = useSelector((state) => state.auth);

  const mode = initialMode;
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [experienceLevel, setExperienceLevel] = useState('Beginner Learner');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [localError, setLocalError] = useState('');

  const redirectTo = location.state?.from?.pathname || '/';

  if (isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  const switchMode = (nextMode) => {
    setLocalError('');
    dispatch(clearAuthError());
    navigate(nextMode === 'register' ? '/register' : '/login', {
      replace: true,
      state: location.state,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLocalError('');

    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setLocalError('Please enter a valid email address.');
      return;
    }

    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters long.');
      return;
    }

    if (mode === 'register') {
      if (name.trim().length < 2) {
        setLocalError('Please enter your full name (at least 2 characters).');
        return;
      }
      if (password !== confirmPassword) {
        setLocalError('Passwords do not match.');
        return;
      }
    }

    if (mode === 'login') {
      const res = await dispatch(loginUser({ email: cleanEmail, password }));
      if (!res.error) navigate(redirectTo, { replace: true });
    } else {
      const res = await dispatch(
        registerUser({
          name: name.trim(),
          email: cleanEmail,
          password,
          confirmPassword,
          experienceLevel,
        })
      );
      if (!res.error) navigate(redirectTo, { replace: true });
    }
  };

  const handleQuickDemo = async () => {
    setLocalError('');
    const res = await dispatch(loginQuickDemo());
    if (!res.error) navigate(redirectTo, { replace: true });
  };

  const activeError = localError || error;

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-white dark:bg-[#070c18] text-slate-900 dark:text-slate-100">
      {/* Left Brand Showcase Panel */}
      <aside className="hidden lg:flex lg:w-[46%] xl:w-[44%] flex-col justify-between p-10 xl:p-12 bg-gradient-to-br from-[#F2FCF9] via-[#F9FEFC] to-[#E6FAF4] dark:from-[#0b1528] dark:via-[#0d192f] dark:to-[#0a2324] border-r border-slate-200/80 dark:border-slate-800/80 relative overflow-hidden">
        <div className="space-y-8 relative z-10">
          <TradeVerseLogo size="lg" />

          <div className="space-y-3 pt-2">
            <h1 className="text-4xl xl:text-[42px] font-display font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.15]">
              Invest. Learn.{' '}
              <span className="text-[#00B386] dark:text-emerald-400">Grow.</span>
            </h1>
            <p className="text-sm xl:text-base text-slate-600 dark:text-slate-300 max-w-md leading-relaxed">
              Practice paper trading, explore NSE &amp; BSE stocks, and build your investment
              skills with TradeVerse.
            </p>
          </div>

          <ul className="space-y-4 pt-1">
            {[
              {
                icon: TrendingUp,
                text: 'Explore Real-time Stock Market Data',
              },
              {
                icon: Wallet,
                text: 'Start with ₹10,00,000 Virtual Balance',
              },
              {
                icon: GraduationCap,
                text: 'Learn & Trade Risk-Free',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.text} className="flex items-center gap-3.5">
                  <span className="h-9 w-9 rounded-full bg-[#DCF7EE] dark:bg-emerald-500/15 border border-[#B8EEDB] dark:border-emerald-500/30 text-[#00B386] dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    {item.text}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="pt-6 relative z-10">
          <MarketGrowthIllustration />
        </div>
      </aside>

      {/* Right Authentication Form Panel */}
      <main className="flex-1 flex flex-col justify-between p-5 sm:p-8 lg:p-10 bg-white dark:bg-[#070c18]">
        {/* Top Utility Row */}
        <div className="max-w-[520px] lg:max-w-none w-full mx-auto flex items-center justify-between gap-3">
          <div className="lg:hidden">
            <TradeVerseLogo size="md" />
          </div>

          <div className="hidden lg:block" />

          <div className="flex items-center gap-2.5 sm:gap-3">
            <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400">
              {mode === 'login' ? "Don't have an account?" : 'Already have an account?'}
            </span>
            <button
              type="button"
              onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
              className="px-4 py-1.5 rounded-full border border-[#00B386] text-[#00B386] dark:text-emerald-400 text-xs font-semibold hover:bg-[#E6FAF4] dark:hover:bg-emerald-500/15 transition-colors"
            >
              {mode === 'login' ? 'Sign Up' : 'Sign In'}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="p-2 rounded-full border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300 hover:text-[#00B386] transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Centered Form Card */}
        <div className="w-full max-w-[440px] mx-auto my-8">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111b30] p-6 sm:p-8 shadow-[0_10px_35px_rgba(15,23,42,0.06)] space-y-5">
            <div className="space-y-1">
              <h2 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
                {mode === 'login' ? 'Welcome Back!' : 'Create Your Account'}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {mode === 'login'
                  ? 'Login to your TradeVerse account'
                  : 'Get ₹10,00,000 virtual capital for NSE & BSE paper trading'}
              </p>
            </div>

            {/* Clean Mode Tabs */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#0b1222] border border-slate-200/80 dark:border-slate-800">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`py-2 rounded-lg text-xs font-bold transition-all ${
                  mode === 'login'
                    ? 'bg-white dark:bg-[#18243f] text-[#00B386] dark:text-emerald-400 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`py-2 rounded-lg text-xs font-bold transition-all ${
                  mode === 'register'
                    ? 'bg-white dark:bg-[#18243f] text-[#00B386] dark:text-emerald-400 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Sign Up
              </button>
            </div>

            {USE_MOCK_DATA && (
              <div className="px-3.5 py-2.5 rounded-xl bg-sky-50 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/25 text-xs text-sky-800 dark:text-sky-300 space-y-1">
                <p>
                  <strong>Standalone Demo Mode (Educational Simulation Only):</strong> Local demo
                  sign-in is not secure production authentication and does{' '}
                  <strong>not</strong> verify passwords.
                </p>
                <p className="text-[11px] opacity-90">
                  Passwords are never stored in browser localStorage.
                </p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="auth-name"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Rohan Sharma"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0b1222] border border-slate-200 dark:border-slate-700/80 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00B386]/25 focus:border-[#00B386] transition-colors"
                    />
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0b1222] border border-slate-200 dark:border-slate-700/80 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00B386]/25 focus:border-[#00B386] transition-colors"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-white dark:bg-[#0b1222] border border-slate-200 dark:border-slate-700/80 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00B386]/25 focus:border-[#00B386] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {mode === 'register' && (
                <>
                  <div>
                    <label
                      htmlFor="auth-confirm"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Confirm Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-confirm"
                        type={showConfirmPassword ? 'text' : 'password'}
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-white dark:bg-[#0b1222] border border-slate-200 dark:border-slate-700/80 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00B386]/25 focus:border-[#00B386] transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((s) => !s)}
                        aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="auth-exp"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Experience Level
                    </label>
                    <div className="relative">
                      <Award className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <select
                        id="auth-exp"
                        value={experienceLevel}
                        onChange={(e) => setExperienceLevel(e.target.value)}
                        className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0b1222] border border-slate-200 dark:border-slate-700/80 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#00B386]/25 focus:border-[#00B386]"
                      >
                        <option value="Beginner Learner">Beginner Learner</option>
                        <option value="Intermediate Learner">Intermediate Learner</option>
                        <option value="Strategy Practitioner">Strategy Practitioner</option>
                      </select>
                    </div>
                  </div>
                </>
              )}

              {activeError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 p-3 text-xs text-rose-600 dark:text-rose-400"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{activeError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-[#00B386] hover:bg-[#009E76] text-white font-semibold text-sm shadow-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                {mode === 'login' ? (
                  <LogIn className="w-4 h-4" />
                ) : (
                  <UserPlus className="w-4 h-4" />
                )}
                <span>
                  {loading
                    ? 'Please wait...'
                    : mode === 'login'
                    ? 'Login'
                    : 'Create Account'}
                </span>
                {!loading && <ArrowRight className="w-4 h-4 opacity-80" />}
              </button>
            </form>

            {USE_MOCK_DATA && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleQuickDemo}
                  className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <Sparkles className="w-4 h-4 text-[#00B386]" />
                  <span>Try Instant Demo Account (₹10,00,000 Virtual)</span>
                </button>
              </div>
            )}

            <p className="text-center text-xs text-slate-500 dark:text-slate-400 pt-1">
              {mode === 'login' ? "Don't have an account?" : 'Already have an account?'}{' '}
              <button
                type="button"
                onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
                className="font-semibold text-[#00B386] dark:text-emerald-400 hover:underline"
              >
                {mode === 'login' ? 'Sign Up' : 'Sign In'}
              </button>
            </p>
          </div>
        </div>

        <p className="text-center text-xs text-slate-500 dark:text-slate-400">
          TradeVerse Paper Trading Platform • Virtual Trading – No Real Money
        </p>
      </main>
    </div>
  );
}
