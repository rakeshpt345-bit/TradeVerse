import { ChevronRight } from 'lucide-react';
import { useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { setSelectedSymbol } from '../../redux/features/marketSlice';
import { getStockPrice } from '../../services/mockData';
import { formatINR } from '../../utils/formatters';
import MiniSparkline from '../common/MiniSparkline';
import StockBadge from '../common/StockBadge';

export default function MostBoughtSection() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { stocks, selectedExchange } = useSelector((state) => state.market);

  const popularStocks = useMemo(() => {
    if (!Array.isArray(stocks) || stocks.length === 0) return [];
    // Highlight highest-volume large-cap stocks consistently
    return [...stocks]
      .sort((a, b) => Number(b.volume || 0) - Number(a.volume || 0))
      .slice(0, 4);
  }, [stocks]);

  const handleOpenStock = (symbol) => {
    dispatch(setSelectedSymbol(symbol));
    navigate(`/stocks/${symbol}?exchange=${selectedExchange}`);
  };

  return (
    <section aria-labelledby="most-bought-heading" className="space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <h2
          id="most-bought-heading"
          className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white"
        >
          Most bought stocks on TradeVerse
        </h2>
        <button
          type="button"
          onClick={() => navigate('/markets')}
          className="inline-flex items-center gap-0.5 text-xs sm:text-sm font-semibold text-[#00B386] dark:text-emerald-400 hover:underline shrink-0"
        >
          <span>See more</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {popularStocks.length === 0 ? (
        <div className="tv-card rounded-xl p-6 text-center text-sm text-slate-500 dark:text-slate-400">
          Loading market stocks...
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {popularStocks.map((stock) => {
            const exPrice = getStockPrice(stock, selectedExchange);
            const change = Number(stock.change || 0);
            const changePct = Number(stock.changePercent || 0);
            const isPos = changePct >= 0;

            return (
              <div
                key={stock.symbol}
                onClick={() => handleOpenStock(stock.symbol)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleOpenStock(stock.symbol);
                  }
                }}
                className="tv-card tv-card-hover rounded-xl p-4 cursor-pointer flex flex-col justify-between gap-3 text-left group"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <StockBadge
                      symbol={stock.symbol}
                      shortCode={stock.shortCode}
                      badgeBg={stock.badgeBg}
                      size="md"
                    />
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                      {selectedExchange}
                    </span>
                  </div>

                  <p className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-2 min-h-[2.5rem] leading-snug group-hover:text-[#00B386] dark:group-hover:text-emerald-400 transition-colors">
                    {stock.name}
                  </p>
                </div>

                <div className="flex items-end justify-between gap-2 pt-1">
                  <div className="min-w-0">
                    <p className="text-sm font-mono-num font-bold text-slate-900 dark:text-white">
                      {formatINR(exPrice)}
                    </p>
                    <p
                      className={`text-[11px] font-mono-num font-medium mt-0.5 truncate ${
                        isPos
                          ? 'text-[#00B386] dark:text-emerald-400'
                          : 'text-rose-500 dark:text-rose-400'
                      }`}
                    >
                      {change >= 0 ? '+' : ''}
                      {change.toFixed(2)} ({changePct >= 0 ? '+' : ''}
                      {changePct.toFixed(2)}%)
                    </p>
                  </div>

                  <div className="shrink-0">
                    <MiniSparkline
                      symbol={stock.symbol}
                      price={exPrice}
                      changePercent={changePct}
                      width={62}
                      height={26}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
