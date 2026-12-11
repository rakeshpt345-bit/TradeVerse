import {
  ArrowLeftRight,
  BarChart3,
  Bookmark,
  ChevronRight,
  ClipboardList,
  GraduationCap,
  Wallet,
} from 'lucide-react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import Card from '../ui/Card';

export default function ProductsAndToolsCard() {
  const navigate = useNavigate();
  const ordersCount = useSelector((state) => state.orders.items.length);
  const watchlistCount = useSelector((state) => state.watchlist.items.length);

  const tools = [
    {
      label: 'Paper Trading Desk',
      to: '/trade',
      icon: ArrowLeftRight,
      iconBg: 'bg-emerald-50 dark:bg-emerald-500/15 text-[#00B386]',
      badge: 'NSE / BSE',
    },
    {
      label: 'All Indian Stocks',
      to: '/markets',
      icon: BarChart3,
      iconBg: 'bg-sky-50 dark:bg-sky-500/15 text-sky-500',
      badge: 'Screener',
    },
    {
      label: 'Holdings & Virtual Wallet',
      to: '/portfolio',
      icon: Wallet,
      iconBg: 'bg-teal-50 dark:bg-teal-500/15 text-teal-600 dark:text-teal-400',
      badge: 'Portfolio',
    },
    {
      label: 'Learning Center',
      to: '/learning',
      icon: GraduationCap,
      iconBg: 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-500',
      badge: 'Guides',
    },
    {
      label: 'Watchlist & Quotes',
      to: '/watchlist',
      icon: Bookmark,
      iconBg: 'bg-violet-50 dark:bg-violet-500/15 text-violet-500',
      badge: `${watchlistCount} saved`,
    },
    {
      label: 'Orders & Transactions',
      to: '/orders',
      icon: ClipboardList,
      iconBg: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300',
      badge: `${ordersCount} logged`,
    },
    {
      label: 'Synthetic Options Chain',
      to: '/options',
      icon: BarChart3,
      iconBg: 'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400',
      badge: 'Black-Scholes',
    },
    {
      label: 'Historical Market Replay',
      to: '/simulation',
      icon: ArrowLeftRight,
      iconBg: 'bg-emerald-50 dark:bg-emerald-500/15 text-[#00B386]',
      badge: 'Isolated Sim',
    },
    {
      label: 'Rolling 30D Simulation',
      to: '/rolling',
      icon: ClipboardList,
      iconBg: 'bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400',
      badge: '30D Offset',
    },
  ];

  return (
    <section aria-labelledby="products-tools-heading" className="space-y-3">
      <h2
        id="products-tools-heading"
        className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white"
      >
        Products &amp; Tools
      </h2>

      <Card className="divide-y divide-slate-100 dark:divide-slate-800/70 overflow-hidden">
        {tools.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.to}
              type="button"
              onClick={() => navigate(item.to)}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/90 dark:hover:bg-slate-800/40 transition-colors text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${item.iconBg}`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <span className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                  {item.label}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {item.badge && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#E6FAF4] dark:bg-emerald-500/15 text-[#00B386] dark:text-emerald-400">
                    {item.badge}
                  </span>
                )}
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>
            </button>
          );
        })}
      </Card>
    </section>
  );
}
