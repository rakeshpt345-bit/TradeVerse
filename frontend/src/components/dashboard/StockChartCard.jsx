import { useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { setActiveTimeframe } from '../../redux/features/marketSlice';
import InteractiveChartWorkspace from '../market/InteractiveChartWorkspace';
import Card from '../ui/Card';

export default function StockChartCard() {
  const dispatch = useDispatch();
  const { stocks, selectedSymbol, selectedExchange, activeTimeframe } = useSelector(
    (state) => state.market
  );

  const stock = useMemo(
    () => stocks.find((s) => s.symbol === selectedSymbol) || stocks[0] || null,
    [stocks, selectedSymbol]
  );

  if (!stock) {
    return (
      <Card className="p-5 flex items-center justify-center min-h-[380px] text-sm text-slate-400">
        Loading market chart data...
      </Card>
    );
  }

  return (
    <Card className="p-4 sm:p-5 flex flex-col justify-between h-full">
      <InteractiveChartWorkspace
        stock={stock}
        exchange={selectedExchange}
        timeframe={activeTimeframe}
        onTimeframeChange={(tf) => dispatch(setActiveTimeframe(tf))}
        inlineHeight={295}
      />
    </Card>
  );
}
