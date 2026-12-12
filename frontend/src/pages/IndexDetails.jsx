import { AlertTriangle, ArrowLeft, Info, RefreshCw, WifiOff } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate, useParams } from 'react-router-dom';
import PriceDelta from '../components/common/PriceDelta';
import InteractiveChartWorkspace from '../components/market/InteractiveChartWorkspace';
import ChartOptionChainSection from '../components/options/ChartOptionChainSection';
import Card from '../components/ui/Card';
import { marketService, resolveIndexId } from '../services/marketService';
import {
  optionsService,
  resolveKnownOptionIndexUnderlying,
  resolveOptionUnderlyingMatch,
} from '../services/optionsService';
import { formatNumber } from '../utils/formatters';

const KNOWN_INDEX_FALLBACK_META = {
  NIFTY50: {
    id: 'NIFTY50',
    name: 'NIFTY 50',
    exchange: 'NSE',
    value: null,
    change: 0,
    changePercent: 0,
    open: null,
    high: null,
    low: null,
    prevClose: null,
  },
  BANKNIFTY: {
    id: 'BANKNIFTY',
    name: 'NIFTY BANK',
    exchange: 'NSE',
    value: null,
    change: 0,
    changePercent: 0,
    open: null,
    high: null,
    low: null,
    prevClose: null,
  },
  SENSEX: {
    id: 'SENSEX',
    name: 'SENSEX',
    exchange: 'BSE',
    value: null,
    change: 0,
    changePercent: 0,
    open: null,
    high: null,
    low: null,
    prevClose: null,
  },
};

function getIndexDescription(indexId) {
  if (indexId === 'NIFTY50') {
    return 'NIFTY 50 is NSE’s benchmark equity index tracking 50 major Indian companies across key sectors. In TradeVerse, index figures are synthetic simulations for educational chart analysis.';
  }
  if (indexId === 'BANKNIFTY') {
    return 'NIFTY BANK (BANKNIFTY) tracks leading liquid banking stocks on NSE. In TradeVerse, values and corresponding option chains are synthetically generated for educational practice.';
  }
  return 'SENSEX is BSE’s benchmark 30-stock market index reflecting large-cap Indian equities. In TradeVerse, index figures are synthetic simulations for educational chart analysis.';
}

export default function IndexDetails() {
  const { indexId } = useParams();
  const navigate = useNavigate();

  const indices = useSelector((state) => state.market.indices);
  const resolvedId = resolveIndexId(decodeURIComponent(indexId || ''));

  const liveStoreIndex = useMemo(
    () => indices.find((item) => resolveIndexId(item.id || item.name) === resolvedId) || null,
    [indices, resolvedId]
  );

  const [fetchedState, setFetchedState] = useState({
    forId: '',
    index: null,
    errorKind: null, // null | 'NOT_FOUND' | 'RATE_LIMITED' | 'NETWORK'
    errorMessage: null,
  });
  const [timeframe, setTimeframe] = useState('1D');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [optionUnderlyings, setOptionUnderlyings] = useState([]);

  useEffect(() => {
    let active = true;
    async function loadOptionUnderlyings() {
      try {
        const res = await optionsService.getUnderlyings();
        if (active && Array.isArray(res?.underlyings)) {
          setOptionUnderlyings(res.underlyings);
        }
      } catch {
        // Fallback keeps NIFTY50/BANKNIFTY/SENSEX resilient while ChartOptionChainSection fetches canonical data
      }
    }
    loadOptionUnderlyings();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function loadIndex() {
      if (!resolvedId) {
        setFetchedState({
          forId: resolvedId,
          index: null,
          errorKind: 'NOT_FOUND',
          errorMessage: 'Market index identifier is required.',
        });
        return;
      }

      try {
        const res = await marketService.getIndexDetails(resolvedId, {
          force: reloadNonce > 0,
        });
        if (!active) return;
        setFetchedState({
          forId: resolvedId,
          index: res?.index || null,
          errorKind: null,
          errorMessage: null,
        });
      } catch (err) {
        if (!active) return;
        const isNotFound =
          err.isNotFound ||
          err.status === 404 ||
          err.code === 'INDEX_NOT_FOUND' ||
          err.code === 'INVALID_INDEX';
        const errorKind = isNotFound
          ? 'NOT_FOUND'
          : err.isRateLimited || err.status === 429 || err.code === 'RATE_LIMITED'
          ? 'RATE_LIMITED'
          : 'NETWORK';

        setFetchedState((prev) => ({
          forId: resolvedId,
          // Preserve previously fetched details for the same index on temporary 429/network failure
          index: prev.forId === resolvedId && !isNotFound ? prev.index : null,
          errorKind,
          errorMessage:
            errorKind === 'RATE_LIMITED'
              ? 'Market data feed is temporarily busy (HTTP 429). Showing available index data.'
              : err.message || `Unable to refresh market index "${resolvedId}".`,
        }));
      }
    }

    loadIndex();
    return () => {
      active = false;
    };
  }, [resolvedId, reloadNonce]);

  const currentErrorKind = fetchedState.forId === resolvedId ? fetchedState.errorKind : null;
  const currentErrorMsg = fetchedState.forId === resolvedId ? fetchedState.errorMessage : null;
  const fetchedIndex = fetchedState.forId === resolvedId ? fetchedState.index : null;

  // NEVER discard Redux store index data for 429/network errors; only reject true 404s
  const isConfirmedNotFound = currentErrorKind === 'NOT_FOUND';
  const index = isConfirmedNotFound
    ? null
    : liveStoreIndex
    ? {
        ...fetchedIndex,
        ...liveStoreIndex,
        candles: fetchedIndex?.candles || liveStoreIndex.candles,
      }
    : fetchedIndex;

  const loading = !index && !currentErrorKind;
  const knownOptionUnderlying = resolveKnownOptionIndexUnderlying(resolvedId);
  const effectiveIndex =
    index || (!isConfirmedNotFound && knownOptionUnderlying ? KNOWN_INDEX_FALLBACK_META[knownOptionUnderlying] : null);
  const optionMetaMatch = useMemo(
    () =>
      resolveOptionUnderlyingMatch(
        optionUnderlyings,
        knownOptionUnderlying || effectiveIndex?.id || resolvedId
      ),
    [optionUnderlyings, knownOptionUnderlying, effectiveIndex?.id, resolvedId]
  );
  const optionUnderlying = knownOptionUnderlying || (optionMetaMatch.supported ? optionMetaMatch.underlying : null);

  const switcherIndices = useMemo(() => {
    if (indices.length > 0) return indices;
    return [
      { id: 'NIFTY50', name: 'NIFTY 50', exchange: 'NSE' },
      { id: 'SENSEX', name: 'SENSEX', exchange: 'BSE' },
      { id: 'BANKNIFTY', name: 'NIFTY BANK', exchange: 'NSE' },
    ];
  }, [indices]);

  if (loading && !effectiveIndex) {
    return (
      <Card className="p-10 text-center max-w-2xl mx-auto my-8 text-sm text-slate-500">
        Loading {resolvedId || 'index'} market data...
      </Card>
    );
  }

  // Genuine 404 Not Found state
  if (isConfirmedNotFound || (!effectiveIndex && !currentErrorKind)) {
    return (
      <Card className="p-10 text-center max-w-xl mx-auto my-8 space-y-4">
        <div className="h-14 w-14 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-500 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-7 h-7" />
        </div>
        <h1 className="text-xl font-display font-bold text-slate-900 dark:text-white">
          Market Index Not Found
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {currentErrorMsg || `No benchmark index was found for "${resolvedId || 'UNKNOWN'}".`}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate('/indices/NIFTY50')}
            className="px-4 py-2.5 rounded-xl bg-[#00B386] hover:bg-[#009E76] text-white text-xs font-bold transition-colors"
          >
            View NIFTY 50
          </button>
          <button
            type="button"
            onClick={() => navigate('/indices/SENSEX')}
            className="px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-bold"
          >
            View SENSEX
          </button>
          <button
            type="button"
            onClick={() => navigate('/indices/BANKNIFTY')}
            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            View BANKNIFTY
          </button>
        </div>
      </Card>
    );
  }

  // Recoverable 429 / network / 5xx state ONLY when no cached or known index layout is available
  if (!effectiveIndex && currentErrorKind) {
    return (
      <Card className="p-10 text-center max-w-xl mx-auto my-8 space-y-4">
        <div className="h-14 w-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
          <WifiOff className="w-7 h-7" />
        </div>
        <h1 className="text-xl font-display font-bold text-slate-900 dark:text-white">
          {currentErrorKind === 'RATE_LIMITED'
            ? 'Market Feed Temporarily Busy'
            : 'Unable to Reach Market Feed'}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {currentErrorMsg || 'Could not load index quotes right now. Please try again shortly.'}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#00B386] hover:bg-[#009E76] text-white text-xs font-bold transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            Back to Explore
          </button>
        </div>
      </Card>
    );
  }

  const indexChartModel = {
    symbol: effectiveIndex.id,
    name: effectiveIndex.name,
    exchange: effectiveIndex.exchange,
    value: effectiveIndex.value ?? 0,
    price: effectiveIndex.value ?? 0,
    prices: { [effectiveIndex.exchange]: effectiveIndex.value ?? 0 },
    change: effectiveIndex.change ?? 0,
    changePercent: effectiveIndex.changePercent ?? 0,
    open: effectiveIndex.open ?? 0,
    high: effectiveIndex.high ?? 0,
    low: effectiveIndex.low ?? 0,
    prevClose: effectiveIndex.prevClose ?? 0,
    candles: effectiveIndex.candles,
    shortCode: effectiveIndex.exchange,
    badgeBg:
      effectiveIndex.id === 'NIFTY50'
        ? '#00B386'
        : effectiveIndex.id === 'BANKNIFTY'
        ? '#7C3AED'
        : '#2563EB',
  };

  return (
    <div className="space-y-5">
      {/* Top Breadcrumb + Index Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[#00B386] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Explore
        </button>

        <div className="flex items-center gap-2 flex-wrap">
          {switcherIndices.map((item) => {
            const itemId = resolveIndexId(item.id || item.name);
            const active = itemId === effectiveIndex.id;
            return (
              <button
                key={itemId}
                type="button"
                onClick={() => navigate(`/indices/${encodeURIComponent(itemId)}`)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#E6FAF4] dark:bg-emerald-500/15 border-[#00B386] text-[#00B386] dark:text-emerald-400'
                    : 'bg-white dark:bg-[#111b30] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                }`}
              >
                {item.name} ({item.exchange})
              </button>
            );
          })}
        </div>
      </div>

      {/* Non-blocking Recoverable Refresh Banner (keeps cached index & chart visible) */}
      {currentErrorKind && (
        <div className="px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-300">
          <div className="flex items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>{currentErrorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 text-white font-semibold hover:bg-amber-700"
          >
            <RefreshCw className="w-3 h-3" />
            Retry
          </button>
        </div>
      )}

      {/* Main Index Quote Banner */}
      <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white">
              {effectiveIndex.name}
            </h1>
            <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              {effectiveIndex.exchange}
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-500/30">
              Simulated Benchmark Index
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Track simulated {effectiveIndex.exchange} benchmark index performance, session range,
            technical levels, and synthetic options.
          </p>
        </div>

        <div className="text-left sm:text-right">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Simulated {effectiveIndex.exchange} Index Value
          </p>
          <p className="text-2xl sm:text-3xl font-display font-extrabold font-mono-num text-slate-900 dark:text-white">
            {effectiveIndex.value != null ? formatNumber(effectiveIndex.value, 2) : 'Loading...'}
          </p>
          {effectiveIndex.value != null && (
            <PriceDelta
              change={effectiveIndex.change}
              changePercent={effectiveIndex.changePercent}
              isCurrency={false}
              size="sm"
            />
          )}
        </div>
      </Card>

      {/* Main Chart Column + Right Info Column */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Main Chart Column: Interactive Chart + Option Chain directly below */}
        <div className="xl:col-span-9 space-y-5 min-w-0">
          <Card className="p-5">
            <InteractiveChartWorkspace
              mode="index"
              stock={indexChartModel}
              exchange={effectiveIndex.exchange}
              timeframe={timeframe}
              onTimeframeChange={setTimeframe}
              inlineHeight={400}
              showToolsInline
              showBottomStats
            />
          </Card>

          {optionUnderlying && (
            <ChartOptionChainSection
              key={optionUnderlying}
              underlying={optionUnderlying}
              displayName={optionMetaMatch.metadata?.displayName || effectiveIndex.name}
              exchange={optionMetaMatch.metadata?.exchange || effectiveIndex.exchange}
              spotPrice={effectiveIndex.value ?? null}
            />
          )}
        </div>

        {/* Right Sidebar Column: Session Stats + About Index */}
        <div className="xl:col-span-3 space-y-5">
          <Card className="p-5 space-y-3">
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
              Session Key Stats
            </h2>
            <div className="grid grid-cols-2 gap-3 text-sm">
              {[
                {
                  label: 'Open',
                  value: effectiveIndex.open != null ? formatNumber(effectiveIndex.open, 2) : '—',
                },
                {
                  label: 'Prev Close',
                  value:
                    effectiveIndex.prevClose != null
                      ? formatNumber(effectiveIndex.prevClose, 2)
                      : '—',
                },
                {
                  label: 'Day High',
                  value: effectiveIndex.high != null ? formatNumber(effectiveIndex.high, 2) : '—',
                  accent: 'text-[#00B386]',
                },
                {
                  label: 'Day Low',
                  value: effectiveIndex.low != null ? formatNumber(effectiveIndex.low, 2) : '—',
                  accent: 'text-rose-500',
                },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800"
                >
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{stat.label}</p>
                  <p
                    className={`mt-1 font-mono-num font-bold text-sm ${
                      stat.accent || 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5 space-y-2.5">
            <div className="flex items-center gap-2 text-slate-800 dark:text-slate-100">
              <Info className="w-4 h-4 text-[#00B386] shrink-0" />
              <h2 className="text-sm font-display font-bold">About {effectiveIndex.name}</h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {getIndexDescription(effectiveIndex.id)}
            </p>
            <button
              type="button"
              onClick={() => navigate('/markets')}
              className="mt-2 w-full py-2.5 rounded-xl bg-[#00B386] hover:bg-[#009E76] text-white text-xs font-bold transition-colors cursor-pointer"
            >
              Browse Constituent Stocks
            </button>
          </Card>
        </div>
      </div>
    </div>
  );
}
