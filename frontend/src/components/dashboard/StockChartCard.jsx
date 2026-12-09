import { BarChart2, ChevronDown, Maximize2, Star } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import {
  setActiveTimeframe,
  setSelectedExchange,
} from '../../redux/features/marketSlice';
import { toggleWatchlist } from '../../redux/features/watchlistSlice';
import { generateCandlestickSeries, getStockPrice } from '../../services/mockData';
import { formatINR } from '../../utils/formatters';
import { createHoldingKey } from '../../utils/money';
import PriceDelta from '../common/PriceDelta';
import StockBadge from '../common/StockBadge';
import CandlestickChart from '../market/CandlestickChart';
import Card from '../ui/Card';

const DASHBOARD_TIMEFRAMES = ['1m', '5m', '15m', '1h', '1D', '1W', '1M'];

export default function StockChartCard() {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const { stocks, selectedSymbol, selectedExchange, activeTimeframe } = useSelector(
    (state) => state.market
  );
  const watchlistItems = useSelector((state) => state.watchlist.items);

  const [showSMA, setShowSMA] = useState(false);
  const [showVolume, setShowVolume] = useState(true);
  const [indicatorsOpen, setIndicatorsOpen] = useState(false);

  const stock = useMemo(
    () => stocks.find((s) => s.symbol === selectedSymbol) || stocks[0] || null,
    [stocks, selectedSymbol]
  );

  const exchangePrice = stock ? getStockPrice(stock, selectedExchange) : 0;

  const candles = useMemo(
    () =>
      stock
        ? generateCandlestickSeries(stock.symbol, activeTimeframe, exchangePrice)
        : [],
    [stock, activeTimeframe, exchangePrice]
  );

  if (!stock) {
    return (
      <Card className="p-5 flex items-center justify-center min-h-[380px] text-sm text-slate-400">
        Loading market chart data...
      </Card>
    );
  }

  const watchKey = createHoldingKey(stock.symbol, selectedExchange);
  const isWatchlisted = watchlistItems.some((item) => item.key === watchKey);

  return (
    <Card className="p-4 sm:p-5 flex flex-col justify-between h-full">
      {/* Stock Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="flex items-center gap-3">
          <StockBadge
            symbol={stock.symbol}
            shortCode={stock.shortCode}
            badgeBg={stock.badgeBg}
            size="lg"
          />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white">
                {stock.symbol}
              </h2>
              <div className="inline-flex rounded-md bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700">
                {['NSE', 'BSE'].map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => dispatch(setSelectedExchange(ex))}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold transition-colors ${
                      selectedExchange === ex
                        ? 'bg-emerald-500 text-white'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {ex}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() =>
                  dispatch(toggleWatchlist({ symbol: stock.symbol, exchange: selectedExchange }))
                }
                title={isWatchlisted ? 'Remove from watchlist' : 'Add to watchlist'}
                className={`p-1 rounded-lg transition-colors ${
                  isWatchlisted
                    ? 'text-amber-400 hover:text-amber-300'
                    : 'text-slate-400 hover:text-amber-400'
                }`}
              >
                <Star className={`w-4 h-4 ${isWatchlisted ? 'fill-current' : ''}`} />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">{stock.name}</p>
          </div>
        </div>

        <div className="text-right">
          <p className="text-xl sm:text-2xl font-display font-bold font-mono-num text-slate-900 dark:text-white">
            {formatINR(exchangePrice)}
          </p>
          <PriceDelta change={stock.change} changePercent={stock.changePercent} size="xs" />
        </div>
      </div>

      {/* Timeframes & Indicators Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 py-3">
        <div className="flex items-center gap-1 flex-wrap">
          {DASHBOARD_TIMEFRAMES.map((tf) => {
            const active = activeTimeframe === tf;
            return (
              <button
                key={tf}
                type="button"
                onClick={() => dispatch(setActiveTimeframe(tf))}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                  active
                    ? 'bg-sky-500/20 text-sky-600 dark:text-sky-300 border border-sky-500/40'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60 border border-transparent'
                }`}
              >
                {tf}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 relative">
          <button
            type="button"
            onClick={() => setIndicatorsOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700/70 hover:border-emerald-500/40 transition-colors"
          >
            <BarChart2 className="w-3.5 h-3.5 text-emerald-500" />
            <span>Indicators</span>
            <ChevronDown className="w-3.5 h-3.5 opacity-70" />
          </button>

          {indicatorsOpen && (
            <div className="absolute right-8 top-9 z-30 w-44 rounded-xl tv-card border border-slate-200 dark:border-slate-700 p-2 shadow-xl text-xs space-y-1">
              <label className="flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <span>Volume Bars</span>
                <input
                  type="checkbox"
                  checked={showVolume}
                  onChange={(e) => setShowVolume(e.target.checked)}
                  className="accent-emerald-500"
                />
              </label>
              <label className="flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <span>SMA (10) Overlay</span>
                <input
                  type="checkbox"
                  checked={showSMA}
                  onChange={(e) => setShowSMA(e.target.checked)}
                  className="accent-sky-500"
                />
              </label>
            </div>
          )}

          <button
            type="button"
            onClick={() => navigate(`/stocks/${stock.symbol}?exchange=${selectedExchange}`)}
            title="Open full stock details"
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:text-emerald-500 border border-slate-200 dark:border-slate-700/70 transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Candlestick Chart */}
      <div className="flex-1 min-h-[290px]">
        <CandlestickChart
          candles={candles}
          height={295}
          showVolume={showVolume}
          showSMA={showSMA}
        />
      </div>
    </Card>
  );
}
