import { ChevronRight, Wallet } from 'lucide-react';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { usePortfolioMetrics } from '../../hooks/usePortfolioMetrics';
import {
  setSelectedExchange,
  setSelectedSymbol,
} from '../../redux/features/marketSlice';
import { formatINR } from '../../utils/formatters';
import PriceDelta from '../common/PriceDelta';
import Card from '../ui/Card';

function EmptyInvestmentsIllustration() {
  return (
    <svg
      viewBox="0 0 180 112"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-40 h-24 mx-auto"
      aria-hidden="true"
    >
      <ellipse cx="90" cy="98" rx="68" ry="8" fill="#E6FAF4" />
      <rect x="64" y="54" width="14" height="36" rx="4" fill="#A7F3D0" />
      <rect x="84" y="42" width="14" height="48" rx="4" fill="#34D399" />
      <rect x="104" y="28" width="14" height="62" rx="4" fill="#00B386" />
      <path
        d="M58 50L82 36L100 41L124 20"
        stroke="#059669"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M116 20H124V28"
        stroke="#059669"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Stylised learner figure */}
      <circle cx="44" cy="48" r="7" fill="#334155" />
      <path
        d="M36 66C36 60 40 57 44 57C48 57 52 60 52 66V80H36V66Z"
        fill="#0F766E"
      />
      <path d="M51 62L63 54" stroke="#334155" strokeWidth="3" strokeLinecap="round" />
      <rect x="38" y="80" width="4.5" height="14" rx="2" fill="#1E293B" />
      <rect x="45.5" y="80" width="4.5" height="14" rx="2" fill="#1E293B" />
    </svg>
  );
}

export default function YourInvestmentsCard() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const {
    enrichedHoldings,
    availableCash,
    reservedCash,
    investedAmount,
    holdingsCurrentValue,
    unrealizedPnL,
    holdingsReturnPercent,
  } = usePortfolioMetrics();

  return (
    <section aria-labelledby="your-investments-heading" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2
          id="your-investments-heading"
          className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white"
        >
          Your Investments
        </h2>
        <button
          type="button"
          onClick={() => navigate('/portfolio')}
          className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#00B386] dark:text-emerald-400 hover:underline"
        >
          <span>Portfolio</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <Card className="p-5 space-y-4">
        {/* Virtual Wallet Summary Bar */}
        <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#0b1222] border border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-lg bg-[#E6FAF4] dark:bg-emerald-500/15 text-[#00B386] flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Available Virtual Cash
              </p>
              <p className="text-sm font-mono-num font-bold text-slate-900 dark:text-white truncate">
                {formatINR(availableCash, { decimals: availableCash % 1 === 0 ? 0 : 2 })}
              </p>
            </div>
          </div>
          {reservedCash > 0 ? (
            <span className="text-[10px] font-mono-num font-medium px-2 py-1 rounded-md bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0">
              Rsrv: {formatINR(reservedCash, { decimals: 0 })}
            </span>
          ) : (
            <span className="text-[10px] font-semibold px-2 py-1 rounded-md bg-[#E6FAF4] dark:bg-emerald-500/15 text-[#00B386] dark:text-emerald-400 shrink-0">
              Paper Wallet
            </span>
          )}
        </div>

        {enrichedHoldings.length === 0 ? (
          <div className="py-3 text-center space-y-3">
            <EmptyInvestmentsIllustration />
            <div>
              <p className="text-base font-display font-bold text-slate-900 dark:text-white">
                You haven&apos;t invested yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Start your virtual investment journey today!
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/markets')}
              className="inline-flex items-center justify-center px-6 py-2.5 rounded-lg bg-[#00B386] hover:bg-[#009E76] text-white text-sm font-semibold shadow-sm transition-colors"
            >
              Explore Stocks
            </button>
          </div>
        ) : (
          <div className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Current Value</p>
                <p className="text-base font-mono-num font-bold text-slate-900 dark:text-white mt-0.5">
                  {formatINR(holdingsCurrentValue)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Total Returns</p>
                <PriceDelta
                  change={unrealizedPnL}
                  changePercent={holdingsReturnPercent}
                  size="xs"
                  className="justify-end mt-1"
                />
              </div>
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Invested</p>
                <p className="text-xs font-mono-num font-semibold text-slate-700 dark:text-slate-200">
                  {formatINR(investedAmount)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Open Positions</p>
                <p className="text-xs font-mono-num font-semibold text-slate-700 dark:text-slate-200">
                  {enrichedHoldings.length} Stocks
                </p>
              </div>
            </div>

            <div className="space-y-2">
              {enrichedHoldings.slice(0, 3).map((item) => {
                const isPos = item.unrealizedPnL >= 0;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      dispatch(setSelectedSymbol(item.symbol));
                      dispatch(setSelectedExchange(item.exchange));
                      navigate(`/stocks/${item.symbol}?exchange=${item.exchange}`);
                    }}
                    className="w-full flex items-center justify-between py-2 px-2.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors text-left"
                  >
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        {item.symbol}{' '}
                        <span className="text-[10px] font-medium text-slate-400">
                          {item.exchange}
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                        {item.quantity} shares
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-mono-num font-semibold text-slate-900 dark:text-white">
                        {formatINR(item.currentValue)}
                      </p>
                      <p
                        className={`text-[11px] font-mono-num font-medium ${
                          isPos ? 'text-[#00B386]' : 'text-rose-500'
                        }`}
                      >
                        {formatINR(item.unrealizedPnL, { showSign: true })}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => navigate('/portfolio')}
              className="w-full py-2.5 rounded-lg bg-[#00B386] hover:bg-[#009E76] text-white text-xs font-semibold transition-colors"
            >
              View Full Portfolio
            </button>
          </div>
        )}
      </Card>
    </section>
  );
}
