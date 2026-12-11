import { useDispatch, useSelector } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';
import { setSelectedExchange } from '../../redux/features/marketSlice';
import { resolveIndexId } from '../../services/marketService';
import { formatNumber } from '../../utils/formatters';

export default function MarketTickerBar() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { indices, selectedExchange } = useSelector((state) => state.market);

  const activeIndexRoute = location.pathname.startsWith('/indices/')
    ? resolveIndexId(decodeURIComponent(location.pathname.replace('/indices/', '')))
    : null;

  return (
    <div className="bg-white dark:bg-[#0b1222] border-b border-slate-200 dark:border-slate-800/80">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-11 flex items-center justify-between gap-4">
        <div
          className="flex items-center gap-3 sm:gap-5 overflow-x-auto no-scrollbar py-1 min-w-0"
          aria-label="Live market indices ticker"
        >
          {indices.length === 0 ? (
            <span className="text-xs text-slate-400">Loading market indices...</span>
          ) : (
            indices.map((idx) => {
              const targetId = idx.id || resolveIndexId(idx.name);
              const isPos = Number(idx.change ?? 0) >= 0;
              const isActive = activeIndexRoute === resolveIndexId(targetId);

              return (
                <button
                  key={targetId || idx.name}
                  type="button"
                  onClick={() => navigate(`/indices/${encodeURIComponent(targetId)}`)}
                  aria-label={`Open ${idx.name} (${idx.exchange}) index details`}
                  className={`inline-flex items-center gap-2 whitespace-nowrap text-xs shrink-0 cursor-pointer px-2.5 py-1 rounded-lg transition-colors ${
                    isActive
                      ? 'bg-[#E6FAF4] dark:bg-emerald-500/15 text-[#00B386] dark:text-emerald-400 ring-1 ring-[#00B386]/35'
                      : 'hover:bg-slate-100/90 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <span className="font-semibold text-slate-700 dark:text-slate-200 tracking-wide">
                    {idx.name}
                  </span>
                  <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                    {formatNumber(idx.value, 2)}
                  </span>
                  <span
                    className={`inline-flex items-center gap-0.5 font-mono-num font-medium ${
                      isPos
                        ? 'text-[#00B386] dark:text-emerald-400'
                        : 'text-rose-500 dark:text-rose-400'
                    }`}
                  >
                    <span className="text-[9px]" aria-hidden="true">
                      {isPos ? '▲' : '▼'}
                    </span>
                    <span>
                      {isPos ? '+' : ''}
                      {Number(idx.change || 0).toFixed(2)} ({isPos ? '+' : ''}
                      {Number(idx.changePercent || 0).toFixed(2)}%)
                    </span>
                  </span>
                </button>
              );
            })
          )}
        </div>

        {/* Global Exchange Toggle Pill */}
        <div className="hidden sm:flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#131d33] border border-slate-200 dark:border-slate-700/70 shrink-0">
          {['NSE', 'BSE'].map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => dispatch(setSelectedExchange(ex))}
              className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                selectedExchange === ex
                  ? 'bg-white dark:bg-slate-800 text-[#00B386] dark:text-emerald-400 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
              }`}
            >
              {ex}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
