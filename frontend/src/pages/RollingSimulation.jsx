import { CalendarClock, Pause, Play, RefreshCw, ShieldAlert, StepForward } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import CandlestickChart from '../components/market/CandlestickChart';
import Card from '../components/ui/Card';
import { simulationService } from '../services/simulationService';
import { marketSocketService } from '../services/socketService';
import { formatINR, formatNumber } from '../utils/formatters';

export default function RollingSimulation() {
  const [rolling, setRolling] = useState(null);
  const [indices, setIndices] = useState([]);
  const [quotes, setQuotes] = useState([]);
  const [selectedSymbol, setSelectedSymbol] = useState('NIFTY50');
  const [timeframe, setTimeframe] = useState('30m');
  const [candles, setCandles] = useState([]);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const searchRef = useRef('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    searchRef.current = search;
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const loadRollingData = useCallback(async () => {
    try {
      const res = await simulationService.getRollingQuotes({
        query: debouncedSearch,
        limit: 60,
      });
      setRolling(res.rolling);
      setIndices(res.indices || []);
      setQuotes(res.quotes || []);
      setErrorMsg('');
    } catch (err) {
      setErrorMsg(err.message || 'Unable to load rolling simulation quotes.');
    }
  }, [debouncedSearch]);

  useEffect(() => {
    let active = true;
    async function initQuotes() {
      try {
        const res = await simulationService.getRollingQuotes({
          query: debouncedSearch,
          limit: 60,
        });
        if (!active) return;
        setRolling(res.rolling);
        setIndices(res.indices || []);
        setQuotes(res.quotes || []);
        setErrorMsg('');
      } catch (err) {
        if (active) setErrorMsg(err.message || 'Unable to load rolling simulation quotes.');
      }
    }
    initQuotes();
    return () => {
      active = false;
    };
  }, [debouncedSearch]);

  useEffect(() => {
    let active = true;
    async function initCandles() {
      try {
        const res = await simulationService.getRollingCandles(selectedSymbol, timeframe, 'NSE');
        if (active) setCandles(res.candles || []);
      } catch {
        if (active) setCandles([]);
      }
    }
    initCandles();
    return () => {
      active = false;
    };
  }, [selectedSymbol, timeframe]);

  useEffect(() => {
    marketSocketService.subscribeRolling();
    const handleTick = (payload) => {
      if (payload?.status) setRolling(payload.status);
      if (payload?.indices) setIndices(payload.indices);
      if (payload?.quotes && !searchRef.current) setQuotes(payload.quotes);
    };
    const handleStatus = (status) => {
      if (status) setRolling(status);
    };

    marketSocketService.onEvent('rolling:tick', handleTick);
    marketSocketService.onEvent('rolling:status', handleStatus);
    return () => {
      marketSocketService.offEvent('rolling:tick', handleTick);
      marketSocketService.offEvent('rolling:status', handleStatus);
      marketSocketService.unsubscribeRolling();
    };
  }, []);

  const handleTogglePause = async () => {
    try {
      const res = rolling?.paused
        ? await simulationService.resumeRolling()
        : await simulationService.pauseRolling();
      setRolling(res.rolling);
    } catch (err) {
      setErrorMsg(err.message || 'Unable to toggle rolling clock.');
    }
  };

  const handleStep = async () => {
    try {
      const res = await simulationService.stepRolling();
      if (res.rolling) setRolling(res.rolling);
      if (res.indices) setIndices(res.indices);
      if (res.quotes && !search) setQuotes(res.quotes);
    } catch (err) {
      setErrorMsg(err.message || 'Unable to step rolling timeline.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-sky-300/70 dark:border-sky-500/30 bg-sky-50/90 dark:bg-sky-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs text-sky-900 dark:text-sky-200">
          <ShieldAlert className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold uppercase tracking-wide">
              SYNTHETIC DATA • ROLLING {rolling?.offsetDays ?? 30}-DAY-OFFSET SAMPLE SIMULATION
            </p>
            <p className="text-[11px] opacity-90 mt-0.5">
              {rolling?.disclaimer ||
                'Generated educational timeline shifted by 30 calendar days. Does NOT represent actual historical or delayed NSE/BSE exchange quotes.'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleTogglePause}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"
          >
            {rolling?.paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            <span>{rolling?.paused ? 'Resume' : 'Pause'}</span>
          </button>
          <button
            type="button"
            onClick={handleStep}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#00B386] text-white text-xs font-bold"
          >
            <StepForward className="w-3.5 h-3.5" /> Step
          </button>
          <button
            type="button"
            onClick={loadRollingData}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
            aria-label="Refresh rolling quotes"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="px-4 py-2 rounded-xl bg-rose-500/10 text-rose-600 text-xs font-semibold">
          {errorMsg}
        </div>
      )}

      {/* Rolling Timeline Status + Index Strip */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <Card className="p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 font-semibold">
            <CalendarClock className="w-4 h-4 text-[#00B386]" />
            <span>30D Shifted Clock</span>
          </div>
          <div className="text-sm font-bold text-slate-900 dark:text-white">
            {rolling?.simulatedDateLabel || 'Calculating...'}
          </div>
          <div className="text-[11px] font-mono-num text-slate-400">
            Offset: -{rolling?.offsetDays ?? 30} days • Ticks: {rolling?.tickCount ?? 0}
          </div>
        </Card>

        {indices.map((idx) => (
          <button
            key={idx.id}
            type="button"
            onClick={() => setSelectedSymbol(idx.id)}
            className={`text-left p-4 rounded-2xl border transition-all tv-card ${
              selectedSymbol === idx.id
                ? 'border-[#00B386] ring-1 ring-[#00B386]/30'
                : 'border-slate-200 dark:border-slate-800'
            }`}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-800 dark:text-slate-100">{idx.name}</span>
              <span className="text-[10px] font-semibold text-slate-400">{idx.exchange}</span>
            </div>
            <div className="text-base font-mono-num font-bold mt-1 text-slate-900 dark:text-white">
              {formatNumber(idx.value, 2)}
            </div>
            <div
              className={`text-xs font-mono-num font-semibold ${
                idx.change >= 0 ? 'text-[#00B386]' : 'text-rose-500'
              }`}
            >
              {idx.change >= 0 ? '+' : ''}
              {idx.change} ({idx.changePercent}%)
            </div>
          </button>
        ))}
      </div>

      {/* Chart + Quotes Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <Card className="lg:col-span-7 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                {selectedSymbol} — Rolling 30-Day-Offset Sample Chart
              </h2>
              <p className="text-[11px] text-slate-500">SIMULATED MARKET • SYNTHETIC SAMPLE</p>
            </div>
            <div className="flex items-center gap-1">
              {['5m', '15m', '30m', '1h', '1D', '1W'].map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => setTimeframe(tf)}
                  className={`px-2 py-1 rounded text-[11px] font-bold ${
                    timeframe === tf
                      ? 'bg-[#00B386] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>
          </div>

          <CandlestickChart candles={candles} symbol={selectedSymbol} timeframe={timeframe} height={310} />
        </Card>

        <Card className="lg:col-span-5 p-4 space-y-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter rolling stocks..."
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          />

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {quotes.map((q) => (
              <button
                key={q.symbol}
                type="button"
                onClick={() => setSelectedSymbol(q.symbol)}
                className="w-full py-2 px-1 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 text-xs"
              >
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">{q.symbol}</div>
                  <div className="text-[10px] text-slate-400">{q.sector}</div>
                </div>
                <div className="text-right font-mono-num">
                  <div className="font-bold text-slate-900 dark:text-white">{formatINR(q.price)}</div>
                  <div className={q.change >= 0 ? 'text-[#00B386]' : 'text-rose-500'}>
                    {q.changePercent >= 0 ? '+' : ''}
                    {q.changePercent}%
                  </div>
                </div>
              </button>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
