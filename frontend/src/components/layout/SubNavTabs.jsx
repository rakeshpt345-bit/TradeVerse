import { NavLink } from 'react-router-dom';

const SECONDARY_TABS = [
  { label: 'Explore', to: '/', end: true },
  { label: 'Holdings', to: '/portfolio' },
  { label: 'Orders', to: '/orders' },
  { label: 'Watchlist', to: '/watchlist' },
  { label: 'Options', to: '/options' },
  { label: 'Historical Replay', to: '/simulation' },
  { label: 'Rolling 30D', to: '/rolling' },
];

export default function SubNavTabs() {
  return (
    <div className="bg-white dark:bg-[#0b1222] border-b border-slate-200 dark:border-slate-800/80">
      <nav
        className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex items-center gap-6 sm:gap-8 overflow-x-auto"
        aria-label="Secondary Navigation"
      >
        {SECONDARY_TABS.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              `py-3 text-sm whitespace-nowrap border-b-2 transition-colors ${
                isActive
                  ? 'border-[#00B386] text-slate-900 dark:text-white font-semibold'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 font-medium'
              }`
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
