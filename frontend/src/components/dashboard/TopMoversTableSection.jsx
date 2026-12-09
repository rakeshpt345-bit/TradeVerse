import { ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { setSelectedSymbol } from '../../redux/features/marketSlice';
import { getStockPrice } from '../../services/mockData';
import { SECTORS } from '../../utils/constants';
import { formatINR } from '../../utils/formatters';
import MiniSparkline from '../common/MiniSparkline';
import StockBadge from '../common/StockBadge';

const MOVER_TABS = [
  { id: 'GAINERS', label: 'Gainers' },
  { id: 'LOSERS', label: 'Losers' },
  { id: 'VOLUME', label: 'Volume shockers' },
];

export default function TopMoversTableSection() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { stocks, selectedExchange } = useSelector((state) => state.market);

  const [activeTab, setActiveTab] = useState('GAINERS');
  const [sectorFilter, setSectorFilter] = useState('All Sectors');

  const rows = useMemo(() => {
    const filtered = stocks.filter(
      (s) => sectorFilter === 'All Sectors' || s.sector === sectorFilter
    );

    if (activeTab === 'LOSERS') {
      return [...filtered]
        .sort((a, b) => Number(a.changePercent || 0) - Number(b.changePercent || 0))
        .slice(0, 6);
    }
    if (activeTab === 'VOLUME') {
      return [...filtered]
        .sort((a, b) => Number(b.volume || 0) - Number(a.volume || 0))
        .slice(0, 6);
    }
    return [...filtered]
      .sort((a, b) => Number(b.changePercent || 0) - Number(a.changePercent || 0))
      .slice(0, 6);
  }, [stocks, activeTab, sectorFilter]);

  const handleRowClick = (symbol) => {
    dispatch(setSelectedSymbol(symbol));
    navigate(`/stocks/${symbol}?exchange=${selectedExchange}`);
  };

  return (
    <section aria-labelledby="top-movers-heading" className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="top-movers-heading"
          className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white"
        >
          Top movers today
        </h2>
        <button
          type="button"
          onClick={() => navigate('/markets')}
          className="inline-flex items-center gap-0.5 text-xs sm:text-sm font-semibold text-[#00B386] dark:text-emerald-400 hover:underline"
        >
          <span>Full market table</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Pill Filter Bar matching Groww UI */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {MOVER_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-1.5 rounded-full text-xs sm:text-[13px] font-semibold border transition-colors ${
                  active
                    ? 'bg-[#E6FAF4] dark:bg-emerald-500/15 border-[#00B386] text-[#00B386] dark:text-emerald-400'
                    : 'bg-white dark:bg-[#111b30] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <select
          aria-label="Filter top movers by sector"
          value={sectorFilter}
          onChange={(e) => setSectorFilter(e.target.value)}
          className="px-3.5 py-1.5 rounded-full text-xs font-medium bg-white dark:bg-[#111b30] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#00B386]"
        >
          {SECTORS.map((sec) => (
            <option key={sec} value={sec}>
              {sec}
            </option>
          ))}
        </select>
      </div>

      {/* Movers Table Card */}
      <div className="tv-card rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/70 dark:bg-[#0b1222]/80 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-3 px-4 font-medium">Company</th>
                <th className="py-3 px-3 font-medium text-right">Market price (₹)</th>
                <th className="py-3 px-3 font-medium text-right">Change %</th>
                <th className="py-3 px-4 font-medium text-right hidden sm:table-cell">
                  Intraday Trend
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-xs text-slate-500">
                    No matching stocks in this category.
                  </td>
                </tr>
              ) : (
                rows.map((stock) => {
                  const exPrice = getStockPrice(stock, selectedExchange);
                  const changePct = Number(stock.changePercent || 0);
                  const isPos = changePct >= 0;

                  return (
                    <tr
                      key={stock.symbol}
                      onClick={() => handleRowClick(stock.symbol)}
                      className="cursor-pointer hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <StockBadge
                            symbol={stock.symbol}
                            shortCode={stock.shortCode}
                            badgeBg={stock.badgeBg}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 dark:text-white truncate">
                              {stock.name}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {stock.symbol} • {selectedExchange}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono-num font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        {formatINR(exPrice)}
                      </td>
                      <td
                        className={`py-3.5 px-3 text-right font-mono-num font-semibold whitespace-nowrap ${
                          isPos
                            ? 'text-[#00B386] dark:text-emerald-400'
                            : 'text-rose-500 dark:text-rose-400'
                        }`}
                      >
                        {changePct >= 0 ? '+' : ''}
                        {changePct.toFixed(2)}%
                      </td>
                      <td className="py-3.5 px-4 hidden sm:table-cell">
                        <div className="flex justify-end">
                          <MiniSparkline
                            symbol={stock.symbol}
                            price={exPrice}
                            changePercent={changePct}
                            width={74}
                            height={24}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
