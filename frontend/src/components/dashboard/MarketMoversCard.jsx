import { useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { setSelectedSymbol } from '../../redux/features/marketSlice';
import { getStockPrice } from '../../services/mockData';
import { formatINR } from '../../utils/formatters';
import PriceDelta from '../common/PriceDelta';
import StockBadge from '../common/StockBadge';
import Card from '../ui/Card';

export default function MarketMoversCard() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { stocks, selectedExchange } = useSelector((state) => state.market);

  const { gainers, losers } = useMemo(() => {
    const sorted = [...stocks].sort((a, b) => b.changePercent - a.changePercent);
    return {
      gainers: sorted.slice(0, 3),
      losers: [...stocks].sort((a, b) => a.changePercent - b.changePercent).slice(0, 3),
    };
  }, [stocks]);

  const renderRow = (stock) => (
    <button
      key={stock.symbol}
      type="button"
      onClick={() => dispatch(setSelectedSymbol(stock.symbol))}
      className="w-full flex items-center justify-between gap-2 py-2 px-2 -mx-2 rounded-xl hover:bg-slate-100/80 dark:hover:bg-slate-800/50 transition-colors text-left"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <StockBadge
          symbol={stock.symbol}
          shortCode={stock.shortCode}
          badgeBg={stock.badgeBg}
          size="sm"
        />
        <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
          {stock.symbol}
        </span>
      </div>
      <div className="text-right shrink-0">
        <PriceDelta
          changePercent={stock.changePercent}
          showAmount={false}
          size="xs"
          className="justify-end"
        />
        <p className="text-xs font-mono-num font-semibold text-slate-900 dark:text-white">
          {formatINR(getStockPrice(stock, selectedExchange))}
        </p>
      </div>
    </button>
  );

  return (
    <div className="flex flex-col gap-4 h-full">
      <Card className="p-4 flex-1">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">
            Top Gainers{' '}
            <span className="text-xs font-normal text-slate-400">({selectedExchange})</span>
          </h3>
          <button
            type="button"
            onClick={() => navigate('/markets')}
            className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
          >
            See All →
          </button>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
          {gainers.map(renderRow)}
        </div>
      </Card>

      <Card className="p-4 flex-1">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">
            Top Losers{' '}
            <span className="text-xs font-normal text-slate-400">({selectedExchange})</span>
          </h3>
          <button
            type="button"
            onClick={() => navigate('/markets')}
            className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
          >
            See All →
          </button>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
          {losers.map(renderRow)}
        </div>
      </Card>
    </div>
  );
}
