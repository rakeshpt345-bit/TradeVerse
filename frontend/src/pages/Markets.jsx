import { ArrowUpDown, Search, Star } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import PriceDelta from '../components/common/PriceDelta';
import StockBadge from '../components/common/StockBadge';
import Card from '../components/ui/Card';
import { setSelectedExchange, setSelectedSymbol } from '../redux/features/marketSlice';
import { toggleWatchlist } from '../redux/features/watchlistSlice';
import { getStockPrice } from '../services/mockData';
import { resolveIndexId } from '../services/marketService';
import { SECTORS } from '../utils/constants';
import { formatINR, formatVolume } from '../utils/formatters';
import { createHoldingKey } from '../utils/money';

export default function Markets() {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const { stocks, indices, selectedExchange } = useSelector((state) => state.market);
  const watchlistItems = useSelector((state) => state.watchlist.items);

  const [exchange, setExchange] = useState('ALL');
  const [sector, setSector] = useState('All Sectors');
  const [moverFilter, setMoverFilter] = useState('ALL');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState('volume');
  const [sortDir, setSortDir] = useState('desc');

  const handleSort = (field) => {
    if (sortBy === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir('desc');
    }
  };

  const filteredStocks = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = stocks.filter((stock) => {
      const matchesEx =
        exchange === 'ALL' ||
        stock.defaultExchange === exchange ||
        stock.exchanges.includes(exchange);
      const matchesSector = sector === 'All Sectors' || stock.sector === sector;
      const matchesMover =
        moverFilter === 'ALL' ||
        (moverFilter === 'GAINERS' && stock.changePercent >= 0) ||
        (moverFilter === 'LOSERS' && stock.changePercent < 0);
      const matchesQuery =
        !q ||
        stock.symbol.toLowerCase().includes(q) ||
        stock.name.toLowerCase().includes(q) ||
        stock.sector.toLowerCase().includes(q);
      return matchesEx && matchesSector && matchesMover && matchesQuery;
    });

    return [...list].sort((a, b) => {
      const valA = a[sortBy];
      const valB = b[sortBy];
      if (typeof valA === 'string') {
        return sortDir === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      return sortDir === 'asc' ? valA - valB : valB - valA;
    });
  }, [stocks, exchange, sector, moverFilter, query, sortBy, sortDir]);

  const getDisplayExchange = (stock) =>
    exchange === 'ALL' ? selectedExchange || stock.defaultExchange : exchange;

  const openStockDetails = (stock) => {
    const ex = getDisplayExchange(stock);
    dispatch(setSelectedSymbol(stock.symbol));
    dispatch(setSelectedExchange(ex));
    navigate(`/stocks/${stock.symbol}?exchange=${ex}`);
  };

  return (
    <div className="space-y-5">
      {/* Header + Index Mini Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white">
            Indian Stock Markets
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Explore simulated NSE &amp; BSE equities, compare intraday ranges, and launch paper
            trades.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {indices.map((idx) => {
            const targetId = resolveIndexId(idx.id || idx.name);
            return (
              <button
                key={targetId || idx.name}
                type="button"
                onClick={() => navigate(`/indices/${encodeURIComponent(targetId)}`)}
                aria-label={`Open ${idx.name} index details`}
                className="px-3.5 py-2 rounded-xl tv-card tv-card-hover flex items-center gap-3 text-xs cursor-pointer"
              >
                <span className="font-semibold text-slate-500 dark:text-slate-400">{idx.name}</span>
                <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                  {idx.value.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
                <PriceDelta changePercent={idx.changePercent} showAmount={false} size="xs" />
              </button>
            );
          })}
        </div>
      </div>

      {/* Filters Toolbar */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0b1222] border border-slate-200 dark:border-slate-800">
            {['ALL', 'NSE', 'BSE'].map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => {
                  setExchange(ex);
                  if (ex === 'NSE' || ex === 'BSE') {
                    dispatch(setSelectedExchange(ex));
                  }
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  exchange === ex
                    ? 'bg-emerald-500 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {ex === 'ALL' ? 'All Exchanges' : ex}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by symbol, company name, or sector..."
              className="w-full pl-10 pr-4 py-2 rounded-xl text-sm bg-slate-100 dark:bg-[#0b1222] border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
          </div>

          <div className="flex items-center gap-1.5">
            {[
              { id: 'ALL', label: 'All' },
              { id: 'GAINERS', label: 'Gainers' },
              { id: 'LOSERS', label: 'Losers' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMoverFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  moverFilter === tab.id
                    ? 'bg-sky-500/15 border-sky-500/40 text-sky-600 dark:text-sky-300'
                    : 'border-slate-200 dark:border-slate-700/70 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {SECTORS.map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => setSector(sec)}
              className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                sector === sec
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/35'
                  : 'bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
              }`}
            >
              {sec}
            </button>
          ))}
        </div>
      </Card>

      {/* Stocks Listing Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-[#0b1222]/80 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-3.5 px-4 font-semibold">
                  <button
                    type="button"
                    onClick={() => handleSort('symbol')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    Stock <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3.5 px-3 font-semibold hidden md:table-cell">Sector</th>
                <th className="py-3.5 px-3 font-semibold text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('price')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    Price <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3.5 px-3 font-semibold text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('changePercent')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    Change <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3.5 px-3 font-semibold text-right hidden lg:table-cell">
                  Day High / Low
                </th>
                <th className="py-3.5 px-3 font-semibold text-right hidden sm:table-cell">
                  <button
                    type="button"
                    onClick={() => handleSort('volume')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    Volume <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3.5 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {filteredStocks.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                    No stocks match your active filters.
                  </td>
                </tr>
              ) : (
                filteredStocks.map((stock) => {
                  const displayEx = getDisplayExchange(stock);
                  const displayPrice = getStockPrice(stock, displayEx);
                  const watchKey = createHoldingKey(stock.symbol, displayEx);
                  const isSaved = watchlistItems.some((item) => item.key === watchKey);

                  return (
                    <tr
                      key={stock.symbol}
                      onClick={() => openStockDetails(stock)}
                      className="cursor-pointer hover:bg-slate-50/90 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <StockBadge
                            symbol={stock.symbol}
                            shortCode={stock.shortCode}
                            badgeBg={stock.badgeBg}
                          />
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-slate-900 dark:text-white">
                                {stock.symbol}
                              </span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-medium">
                                {displayEx}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                              {stock.name}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-xs text-slate-500 dark:text-slate-400 hidden md:table-cell">
                        {stock.sector}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono-num font-bold text-slate-900 dark:text-white">
                        {formatINR(displayPrice)}
                      </td>
                      <td className="py-3.5 px-3 text-right">
                        <PriceDelta
                          change={stock.change}
                          changePercent={stock.changePercent}
                          size="xs"
                          className="justify-end"
                        />
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono-num text-xs text-slate-600 dark:text-slate-300 hidden lg:table-cell">
                        <span className="text-emerald-500">{formatINR(stock.high)}</span>
                        <span className="mx-1 text-slate-400">/</span>
                        <span className="text-rose-500">{formatINR(stock.low)}</span>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono-num text-xs text-slate-600 dark:text-slate-300 hidden sm:table-cell">
                        {formatVolume(stock.volume)}
                      </td>
                      <td
                        className="py-3.5 px-4 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              dispatch(toggleWatchlist({ symbol: stock.symbol, exchange: displayEx }))
                            }
                            aria-label={`Toggle ${stock.symbol} ${displayEx} watchlist`}
                            className={`p-1.5 rounded-lg border transition-colors ${
                              isSaved
                                ? 'border-amber-400/40 bg-amber-400/10 text-amber-400'
                                : 'border-slate-200 dark:border-slate-700 text-slate-400 hover:text-amber-400'
                            }`}
                          >
                            <Star className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              dispatch(setSelectedSymbol(stock.symbol));
                              dispatch(setSelectedExchange(displayEx));
                              navigate(`/trade?symbol=${stock.symbol}&exchange=${displayEx}&side=BUY`);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold transition-colors"
                          >
                            Trade
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
