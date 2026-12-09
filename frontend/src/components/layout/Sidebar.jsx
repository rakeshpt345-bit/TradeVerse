import {
  ArrowLeftRight,
  Award,
  BarChart3,
  BookOpen,
  Bookmark,
  ClipboardList,
  Compass,
  PieChart,
  Settings,
  Trophy,
  User,
  X,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import TradeVerseLogo from '../common/TradeVerseLogo';

const PRIMARY_NAV = [
  { label: 'Explore', to: '/', icon: Compass },
  { label: 'Holdings', to: '/portfolio', icon: PieChart },
  { label: 'Orders', to: '/orders', icon: ClipboardList },
  { label: 'Watchlist', to: '/watchlist', icon: Bookmark },
  { label: 'Markets', to: '/markets', icon: BarChart3 },
  { label: 'Trade Desk', shortLabel: 'Trade', to: '/trade', icon: ArrowLeftRight },
  { label: 'Challenges', to: '/challenges', icon: Trophy },
  { label: 'Leaderboard', shortLabel: 'Leaders', to: '/leaderboard', icon: Award },
  { label: 'Learning', to: '/learning', icon: BookOpen },
];

const UTILITY_NAV = [
  { label: 'Profile', to: '/profile', icon: User },
  { label: 'Settings', to: '/settings', icon: Settings },
];

export default function Sidebar({ mobileOpen, onClose }) {
  const desktopRail = (
    <div className="flex h-full flex-col justify-between px-2 py-3 bg-white dark:bg-[#0b1222] border-r border-slate-200 dark:border-slate-800/80 select-none overflow-y-auto">
      <nav className="space-y-1" aria-label="Primary Sidebar">
        {PRIMARY_NAV.map(({ label, shortLabel, to, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-1 px-1.5 py-2.5 rounded-xl text-[11px] font-medium transition-colors text-center ${
                isActive
                  ? 'bg-[#E6FAF4] dark:bg-emerald-500/15 text-[#00B386] dark:text-emerald-400 font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/50'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Icon
                  className={`w-[18px] h-[18px] shrink-0 ${
                    isActive ? 'text-[#00B386] dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'
                  }`}
                />
                <span className="leading-tight truncate w-full">{shortLabel || label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="pt-3 mt-3 border-t border-slate-100 dark:border-slate-800 space-y-1">
        {UTILITY_NAV.map(({ label, to, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-1 px-1.5 py-2 rounded-xl text-[11px] font-medium transition-colors text-center ${
                isActive
                  ? 'bg-[#E6FAF4] dark:bg-emerald-500/15 text-[#00B386] dark:text-emerald-400 font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/50'
              }`
            }
          >
            <Icon className="w-[18px] h-[18px] shrink-0" />
            <span className="leading-tight">{label}</span>
          </NavLink>
        ))}
      </div>
    </div>
  );

  const mobileDrawerContent = (
    <div className="flex h-full flex-col justify-between px-4 py-4 bg-white dark:bg-[#0b1222] border-r border-slate-200 dark:border-slate-800 select-none overflow-y-auto">
      <div>
        <div className="flex items-center justify-between pb-4 mb-3 border-b border-slate-100 dark:border-slate-800">
          <TradeVerseLogo size="md" showTagline />
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="space-y-1" aria-label="Mobile Navigation">
          {[...PRIMARY_NAV, ...UTILITY_NAV].map(({ label, to, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              onClick={() => onClose?.()}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#E6FAF4] dark:bg-emerald-500/15 text-[#00B386] dark:text-emerald-400 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`
              }
            >
              <Icon className="w-[18px] h-[18px] shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Compact Groww-style Icon Rail */}
      <aside className="hidden lg:block w-[92px] shrink-0 h-[calc(100vh-4rem)] sticky top-16 z-20">
        {desktopRail}
      </aside>

      {/* Mobile & Tablet Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={onClose}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[82vw] h-full z-10 shadow-2xl">
            {mobileDrawerContent}
          </aside>
        </div>
      )}
    </>
  );
}
