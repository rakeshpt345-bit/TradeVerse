import {
  Activity,
  Bell,
  BookOpen,
  ChevronDown,
  LogOut,
  Menu,
  Moon,
  ReceiptText,
  Search,
  Settings,
  Sun,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { NavLink, useNavigate } from 'react-router-dom';
import { useTheme } from '../../context/themeStore';
import {
  logoutUserThunk,
  markAllNotificationsRead,
} from '../../redux/features/authSlice';
import {
  setSelectedSymbol,
  toggleLiveSimulation,
} from '../../redux/features/marketSlice';
import { getStockPrice } from '../../services/mockData';
import { formatINR } from '../../utils/formatters';
import PriceDelta from '../common/PriceDelta';
import StockBadge from '../common/StockBadge';
import TradeVerseLogo from '../common/TradeVerseLogo';

const TOP_NAV_LINKS = [
  { label: 'Stocks', to: '/markets' },
  { label: 'Trade Desk', to: '/trade' },
  { label: 'Options', to: '/options' },
  { label: 'Simulation', to: '/simulation' },
  { label: 'Learning', to: '/learning' },
];

export default function TopHeader() {
  const { theme, toggleTheme } = useTheme();
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const { stocks, liveSimulation, selectedExchange } = useSelector((state) => state.market);
  const { user, notifications, authMode } = useSelector((state) => state.auth);
  const availableBalance = useSelector((state) => state.wallet.availableBalance);

  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const searchRef = useRef(null);
  const notifRef = useRef(null);
  const profileRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setSearchFocused(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const searchResults = query.trim()
    ? stocks
        .filter(
          (s) =>
            s.symbol.toLowerCase().includes(query.toLowerCase()) ||
            s.name.toLowerCase().includes(query.toLowerCase())
        )
        .slice(0, 6)
    : [];

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleSelectStock = (symbol) => {
    dispatch(setSelectedSymbol(symbol));
    setQuery('');
    setSearchFocused(false);
    setMobileMenuOpen(false);
    navigate(`/stocks/${symbol}?exchange=${selectedExchange}`);
  };

  const handleLogout = async () => {
    setProfileOpen(false);
    setMobileMenuOpen(false);
    await dispatch(logoutUserThunk());
    navigate('/login', { replace: true });
  };

  return (
    <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0b1222]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800/80">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-5">
        {/* Left: TradeVerse Logo + Horizontal Top Navigation Links */}
        <div className="flex items-center gap-5 lg:gap-7 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center text-left focus:outline-none"
            aria-label="TradeVerse home"
          >
            <TradeVerseLogo size="md" />
          </button>

          <nav className="hidden md:flex items-center gap-1" aria-label="Primary Navigation">
            {TOP_NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `px-3 py-1.5 rounded-lg text-sm transition-colors ${
                    isActive
                      ? 'text-[#00B386] dark:text-emerald-400 font-semibold bg-[#E6FAF4]/70 dark:bg-emerald-500/10'
                      : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white font-medium hover:bg-slate-100/70 dark:hover:bg-slate-800/50'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>

        {/* Center: Clean Pill Search Bar */}
        <div ref={searchRef} className="relative flex-1 max-w-md">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 sm:left-4 pointer-events-none" />
            <input
              type="text"
              value={query}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search stocks, companies and more..."
              aria-label="Search NSE and BSE stocks"
              className="w-full pl-9 sm:pl-10 pr-4 py-2 rounded-full text-sm bg-slate-100/85 dark:bg-[#131d33] border border-slate-200/80 dark:border-slate-700/70 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-[#16213a] focus:outline-none focus:ring-2 focus:ring-[#00B386]/25 focus:border-[#00B386] transition-all"
            />
          </div>

          {searchFocused && query.trim().length > 0 && (
            <div className="absolute left-0 right-0 mt-2 rounded-2xl tv-card border border-slate-200 dark:border-slate-700/80 shadow-xl overflow-hidden z-50">
              {searchResults.length > 0 ? (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {searchResults.map((stock) => {
                    const exPrice = getStockPrice(stock, selectedExchange);
                    return (
                      <li key={stock.symbol}>
                        <button
                          type="button"
                          onClick={() => handleSelectStock(stock.symbol)}
                          className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors text-left"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <StockBadge
                              symbol={stock.symbol}
                              shortCode={stock.shortCode}
                              badgeBg={stock.badgeBg}
                              size="sm"
                            />
                            <div className="truncate">
                              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                                {stock.symbol}{' '}
                                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                                  {selectedExchange}
                                </span>
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {stock.name}
                              </p>
                            </div>
                          </div>
                          <div className="text-right shrink-0 ml-2">
                            <p className="text-sm font-mono-num font-semibold text-slate-900 dark:text-white">
                              {formatINR(exPrice)}
                            </p>
                            <PriceDelta
                              changePercent={stock.changePercent}
                              showAmount={false}
                              size="xs"
                            />
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="px-4 py-4 text-xs text-slate-500 dark:text-slate-400 text-center">
                  No matching NSE/BSE stocks found for &ldquo;{query}&rdquo;
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Wallet Cash Pill, Sim Feed Toggle, Theme Toggle, Notifications, Profile, Mobile Menu */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/portfolio')}
            title="View Virtual Wallet & Holdings"
            className="hidden xl:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-50 dark:bg-[#131d33] border border-slate-200 dark:border-slate-700/70 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#00B386] transition-colors"
          >
            <Wallet className="w-3.5 h-3.5 text-[#00B386]" />
            <span className="font-mono-num font-semibold">
              {formatINR(availableBalance, { decimals: availableBalance % 1 === 0 ? 0 : 2 })}
            </span>
          </button>

          <button
            type="button"
            onClick={() => dispatch(toggleLiveSimulation())}
            title="Toggle simulated market price ticks"
            className={`hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
              liveSimulation
                ? 'bg-emerald-50 dark:bg-emerald-500/15 border-[#00B386]/40 text-[#00B386] dark:text-emerald-400'
                : 'bg-slate-50 dark:bg-[#131d33] border-slate-200 dark:border-slate-700/70 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>{liveSimulation ? 'Sim Tick: ON' : 'Sim Feed'}</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            className="hidden sm:inline-flex p-2 rounded-full text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#131d33] hover:text-[#00B386] transition-colors"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {/* Notifications */}
          <div ref={notifRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setNotifOpen((prev) => !prev);
                if (!notifOpen && unreadCount > 0) {
                  dispatch(markAllNotificationsRead());
                }
              }}
              aria-label="Notifications"
              className="relative p-2 rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#131d33] hover:text-[#00B386] transition-colors"
            >
              <Bell className="w-[18px] h-[18px]" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-[#0b1222]" />
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 rounded-2xl tv-card border border-slate-200 dark:border-slate-700/80 shadow-xl overflow-hidden z-50">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    Notifications
                  </span>
                  <span className="text-[11px] text-[#00B386] font-medium">
                    Virtual Paper Trading
                  </span>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
                  {notifications.length === 0 ? (
                    <div className="px-4 py-6 text-center text-xs text-slate-500">
                      No notifications yet.
                    </div>
                  ) : (
                    notifications.map((item) => (
                      <div key={item.id} className="px-4 py-3 text-xs">
                        <div className="flex items-center justify-between mb-0.5">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {item.title}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono-num">
                            {item.time}
                          </span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                          {item.message}
                        </p>
                      </div>
                    ))
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen(false);
                    navigate('/orders');
                  }}
                  className="w-full py-2.5 text-xs font-semibold text-[#00B386] dark:text-emerald-400 bg-slate-50 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  View Order History →
                </button>
              </div>
            )}
          </div>

          {/* User Profile Menu */}
          <div ref={profileRef} className="relative">
            <button
              type="button"
              onClick={() => setProfileOpen((prev) => !prev)}
              aria-label="User profile menu"
              className="inline-flex items-center gap-1.5 pl-1 pr-1.5 py-1 rounded-full hover:bg-slate-100 dark:hover:bg-[#131d33] transition-colors"
            >
              <span className="h-8 w-8 rounded-full bg-[#00B386] text-white font-bold text-xs flex items-center justify-center shadow-xs">
                {user?.initials || 'U'}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 hidden sm:block" />
            </button>

            {profileOpen && (
              <div className="absolute right-0 mt-2 w-64 rounded-2xl tv-card border border-slate-200 dark:border-slate-700/80 shadow-xl overflow-hidden z-50">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {user?.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {user?.email}
                  </p>
                  <p className="mt-1.5 text-xs font-mono-num text-[#00B386] dark:text-emerald-400 font-semibold">
                    Virtual Wallet: {formatINR(availableBalance)}
                  </p>
                  {authMode === 'DEMO_LOCAL' && (
                    <span className="mt-1 inline-block text-[10px] px-2 py-0.5 rounded bg-sky-500/10 text-sky-600 dark:text-sky-400 font-medium">
                      Standalone Demo Session
                    </span>
                  )}
                </div>
                <div className="p-1.5 space-y-0.5 text-sm">
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('/portfolio');
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors text-left"
                  >
                    <Wallet className="w-4 h-4 text-[#00B386]" />
                    <span>Wallet &amp; Portfolio</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('/orders');
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors text-left"
                  >
                    <ReceiptText className="w-4 h-4 text-slate-500" />
                    <span>Orders &amp; Transactions</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('/learning');
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors text-left"
                  >
                    <BookOpen className="w-4 h-4 text-slate-500" />
                    <span>Learning Center</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('/profile');
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors text-left"
                  >
                    <User className="w-4 h-4 text-slate-500" />
                    <span>Profile</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('/settings');
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors text-left"
                  >
                    <Settings className="w-4 h-4 text-slate-500" />
                    <span>Settings</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors text-left"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Mobile Menu Toggle (No vertical sidebar) */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Collapsible Horizontal Mobile Navigation Panel */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b1222] px-4 py-3 space-y-2 shadow-lg">
          <div className="grid grid-cols-2 gap-2 text-sm">
            {[
              { label: 'Explore', to: '/' },
              { label: 'Stocks', to: '/markets' },
              { label: 'Trade Desk', to: '/trade' },
              { label: 'Options', to: '/options' },
              { label: 'Historical Replay', to: '/simulation' },
              { label: 'Rolling 30D', to: '/rolling' },
              { label: 'Holdings & Wallet', to: '/portfolio' },
              { label: 'Orders', to: '/orders' },
              { label: 'Watchlist', to: '/watchlist' },
              { label: 'Learning', to: '/learning' },
              { label: 'Profile', to: '/profile' },
              { label: 'Settings', to: '/settings' },
            ].map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
                    isActive
                      ? 'bg-[#E6FAF4] dark:bg-emerald-500/15 text-[#00B386] dark:text-emerald-400'
                      : 'bg-slate-50 dark:bg-slate-900/60 text-slate-700 dark:text-slate-200'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            <span className="font-mono-num text-[#00B386] font-semibold">
              Cash: {formatINR(availableBalance)}
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
