import { ArrowUpRight, Plus, Star, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import PriceDelta from '../components/common/PriceDelta';
import StockBadge from '../components/common/StockBadge';
import Card from '../components/ui/Card';
import {
  setSelectedExchange,
  setSelectedSymbol,
} from '../redux/features/marketSlice';
import {
  addToWatchlist,
  removeFromWatchlist,
} from '../redux/features/watchlistSlice';
import { getStockPrice } from '../services/mockData';
import { formatINR, formatVolume } from '../utils/formatters';
import { createHoldingKey } from '../utils/money';

export default function Watchlist() {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const stocks = useSelector((state) => state.market.stocks);
  const watchlistItems = useSelector((state) => state.watchlist.items);

  const [selectedToAdd, setSelectedToAdd] = useState(stocks[0]?.symbol || 'RELIANCE');
  const [selectedExchangeToAdd, setSelectedExchangeToAdd] = useState('NSE');

  const watchedEntries = watchlistItems
    .map((entry) => {
      const stock = stocks.find((s) => s.symbol === entry.symbol);
      if (!stock) return null;
      return {
        ...stock,
        watchKey: entry.key,
        watchExchange: entry.exchange,
        exchangePrice: getStockPrice(stock, entry.exchange),
      };
    })
    .filter(Boolean);

  const handleAdd = () => {
    if (!selectedToAdd) return;
    dispatch(
      addToWatchlist({
        symbol: selectedToAdd,
        exchange: selectedExchangeToAdd,
      })
    );
  };

  const alreadyExists = watchlistItems.some(
    (item) => item.key === createHoldingKey(selectedToAdd, selectedExchangeToAdd)
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white">
            Your Watchlist
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Track favorite NSE &amp; BSE stocks and jump straight into charts or virtual orders.
          </p>
        </div>

        {/* Add Stock + Exchange Selector */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Choose stock to add to watchlist"
            value={selectedToAdd}
            onChange={(e) => setSelectedToAdd(e.target.value)}
            className="px-3 py-2 rounded-xl text-xs sm:text-sm bg-white dark:bg-[#111b30] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none"
          >
            {stocks.map((s) => (
              <option key={s.symbol} value={s.symbol}>
                {s.symbol} — {s.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Choose exchange for watchlist"
            value={selectedExchangeToAdd}
            onChange={(e) => setSelectedExchangeToAdd(e.target.value)}
            className="px-3 py-2 rounded-xl text-xs sm:text-sm bg-white dark:bg-[#111b30] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none"
          >
            <option value="NSE">NSE</option>
            <option value="BSE">BSE</option>
          </select>
          <button
            type="button"
            disabled={alreadyExists}
            onClick={handleAdd}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white text-xs sm:text-sm font-bold shadow-md shadow-emerald-500/20 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>{alreadyExists ? 'Added' : 'Add Stock'}</span>
          </button>
        </div>
      </div>

      {watchedEntries.length === 0 ? (
        <Card className="p-10 text-center space-y-3">
          <Star className="w-10 h-10 text-amber-400 mx-auto opacity-80" />
          <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
            Your Watchlist is Empty
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Use the selector above or star stocks from the Markets page to track exchange-specific
            quotes here.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {watchedEntries.map((stock) => (
            <Card key={stock.watchKey} hover className="p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <StockBadge
                    symbol={stock.symbol}
                    shortCode={stock.shortCode}
                    badgeBg={stock.badgeBg}
                    size="md"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                        {stock.symbol}
                      </h3>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                        {stock.watchExchange}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {stock.name}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    dispatch(
                      removeFromWatchlist({
                        symbol: stock.symbol,
                        exchange: stock.watchExchange,
                      })
                    )
                  }
                  title="Remove from watchlist"
                  aria-label={`Remove ${stock.symbol} ${stock.watchExchange} from watchlist`}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-end justify-between">
                <div>
                  <p className="text-2xl font-display font-extrabold font-mono-num text-slate-900 dark:text-white">
                    {formatINR(stock.exchangePrice)}
                  </p>
                  <PriceDelta
                    change={stock.change}
                    changePercent={stock.changePercent}
                    size="xs"
                    className="mt-0.5"
                  />
                </div>
                <div className="text-right text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                  <p>H: {formatINR(stock.high)}</p>
                  <p>L: {formatINR(stock.low)}</p>
                  <p>Vol: {formatVolume(stock.volume)}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-3 border-t border-slate-200/70 dark:border-slate-800/70">
                <button
                  type="button"
                  onClick={() => {
                    dispatch(setSelectedSymbol(stock.symbol));
                    dispatch(setSelectedExchange(stock.watchExchange));
                    navigate(`/stocks/${stock.symbol}?exchange=${stock.watchExchange}`);
                  }}
                  className="py-2 px-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1 transition-colors"
                >
                  <span>Stock Details</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    dispatch(setSelectedSymbol(stock.symbol));
                    dispatch(setSelectedExchange(stock.watchExchange));
                    navigate(
                      `/trade?symbol=${stock.symbol}&exchange=${stock.watchExchange}&side=BUY`
                    );
                  }}
                  className="py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold transition-colors"
                >
                  Trade Now
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
