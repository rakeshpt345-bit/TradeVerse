import { AlertTriangle, ArrowLeft, RefreshCw, Star, WifiOff } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import PriceDelta from '../components/common/PriceDelta';
import StockBadge from '../components/common/StockBadge';
import InteractiveChartWorkspace from '../components/market/InteractiveChartWorkspace';
import ChartOptionChainSection from '../components/options/ChartOptionChainSection';
import Card from '../components/ui/Card';
import {
  setSelectedExchange,
  setSelectedSymbol,
} from '../redux/features/marketSlice';
import { toggleWatchlist } from '../redux/features/watchlistSlice';
import { marketService } from '../services/marketService';
import { getStockPrice } from '../services/mockData';
import { optionsService, resolveOptionUnderlyingMatch } from '../services/optionsService';
import { formatINR, formatVolume } from '../utils/formatters';
import { createHoldingKey, mulMoney, subMoney } from '../utils/money';

export default function StockDetails() {
  const { symbol } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const { stocks, selectedExchange } = useSelector((state) => state.market);
  const watchlistItems = useSelector((state) => state.watchlist.items);
  const holdings = useSelector((state) => state.portfolio.holdings);

  const normalizedSymbol = String(symbol || '').trim().toUpperCase();
  const paramExchange = String(searchParams.get('exchange') || '').toUpperCase();
  const activeExchange =
    paramExchange === 'NSE' || paramExchange === 'BSE' ? paramExchange : selectedExchange;

  const storeStock = useMemo(
    () => stocks.find((s) => s.symbol === normalizedSymbol) || null,
    [normalizedSymbol, stocks]
  );

  const [fetchedDetail, setFetchedDetail] = useState(null);
  const [errorState, setErrorState] = useState({ kind: null, message: null });
  const [timeframe, setTimeframe] = useState('1D');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [optionUnderlyings, setOptionUnderlyings] = useState([]);

  useEffect(() => {
    let active = true;
    async function checkOptionSupport() {
      try {
        const res = await optionsService.getUnderlyings();
        if (active && Array.isArray(res?.underlyings)) {
          setOptionUnderlyings(res.underlyings);
        }
      } catch {
        if (active) setOptionUnderlyings([]);
      }
    }
    checkOptionSupport();
    return () => {
      active = false;
    };
  }, []);

  const optionSupport = useMemo(
    () => resolveOptionUnderlyingMatch(optionUnderlyings, normalizedSymbol),
    [optionUnderlyings, normalizedSymbol]
  );

  useEffect(() => {
    let active = true;
    async function verifyStock() {
      try {
        const res = await marketService.getStockDetails(normalizedSymbol, activeExchange, {
          force: reloadNonce > 0,
        });
        if (active) {
          setFetchedDetail(res?.stock || null);
          setErrorState({ kind: null, message: null });
        }
      } catch (err) {
        if (active) {
          const isNotFound =
            err.isNotFound ||
            err.status === 404 ||
            err.code === 'STOCK_NOT_FOUND' ||
            err.code === 'INVALID_SYMBOL';
          if (isNotFound) {
            setFetchedDetail(null);
          }
          setErrorState({
            kind: isNotFound
              ? 'NOT_FOUND'
              : err.isRateLimited || err.status === 429
              ? 'RATE_LIMITED'
              : 'NETWORK',
            message:
              err.message || `Stock "${normalizedSymbol}" was not found.`,
          });
        }
      }
    }
    verifyStock();
    return () => {
      active = false;
    };
  }, [normalizedSymbol, activeExchange, reloadNonce]);

  const isConfirmedNotFound = errorState.kind === 'NOT_FOUND';
  const stock = isConfirmedNotFound
    ? null
    : storeStock
    ? {
        ...fetchedDetail,
        ...storeStock,
        candles: fetchedDetail?.symbol === normalizedSymbol ? fetchedDetail.candles : undefined,
      }
    : fetchedDetail?.symbol === normalizedSymbol
    ? fetchedDetail
    : null;

  useEffect(() => {
    if (stock?.symbol) {
      dispatch(setSelectedSymbol(stock.symbol));
    }
    if (paramExchange === 'NSE' || paramExchange === 'BSE') {
      dispatch(setSelectedExchange(paramExchange));
    }
  }, [stock?.symbol, paramExchange, dispatch]);

  const exchangePrice = stock ? getStockPrice(stock, activeExchange) : 0;

  if (isConfirmedNotFound || (!stock && !errorState.kind)) {
    return (
      <Card className="p-10 text-center max-w-xl mx-auto my-8 space-y-4">
        <div className="h-14 w-14 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-500 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-7 h-7" />
        </div>
        <h1 className="text-xl font-display font-bold text-slate-900 dark:text-white">
          Stock Not Found
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {errorState.message || (
            <>
              No NSE or BSE listing was found for symbol{' '}
              <span className="font-mono-num font-bold text-slate-800 dark:text-slate-200">
                &ldquo;{normalizedSymbol || 'UNKNOWN'}&rdquo;
              </span>
              .
            </>
          )}
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate('/markets')}
            className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold transition-colors"
          >
            Browse Markets
          </button>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            Back to Dashboard
          </button>
        </div>
      </Card>
    );
  }

  if (!stock && errorState.kind) {
    return (
      <Card className="p-10 text-center max-w-xl mx-auto my-8 space-y-4">
        <div className="h-14 w-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-500 flex items-center justify-center mx-auto">
          <WifiOff className="w-7 h-7" />
        </div>
        <h1 className="text-xl font-display font-bold text-slate-900 dark:text-white">
          {errorState.kind === 'RATE_LIMITED'
            ? 'Market Feed Temporarily Busy'
            : 'Unable to Reach Market Feed'}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">{errorState.message}</p>
        <button
          type="button"
          onClick={() => setReloadNonce((n) => n + 1)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#00B386] hover:bg-[#009E76] text-white text-xs font-bold"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Retry
        </button>
      </Card>
    );
  }

  const watchKey = createHoldingKey(stock.symbol, activeExchange);
  const isWatchlisted = watchlistItems.some((item) => item.key === watchKey);

  const holdingKey = createHoldingKey(stock.symbol, activeExchange);
  const holding = holdings.find(
    (h) => createHoldingKey(h.symbol, h.exchange) === holdingKey
  );
  const availableQty = holding
    ? Math.max(0, holding.quantity - (holding.reservedQuantity || 0))
    : 0;

  const switchExchange = (ex) => {
    dispatch(setSelectedExchange(ex));
    setSearchParams({ exchange: ex }, { replace: true });
  };

  const goToTrade = (side) => {
    dispatch(setSelectedSymbol(stock.symbol));
    dispatch(setSelectedExchange(activeExchange));
    navigate(`/trade?symbol=${stock.symbol}&exchange=${activeExchange}&side=${side}`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/markets')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-emerald-500 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Markets
        </button>

        {/* Exchange Selector */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#111b30] border border-slate-200 dark:border-slate-800">
          {['NSE', 'BSE'].map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => switchExchange(ex)}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                activeExchange === ex
                  ? 'bg-emerald-500 text-white'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {ex}
            </button>
          ))}
        </div>
      </div>

      {/* Main Stock Banner */}
      <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <StockBadge
            symbol={stock.symbol}
            shortCode={stock.shortCode}
            badgeBg={stock.badgeBg}
            size="lg"
          />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white">
                {stock.symbol}
              </h1>
              <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                {activeExchange}
              </span>
              <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-indigo-500/10 text-indigo-500 dark:text-indigo-300">
                {stock.sector}
              </span>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">{stock.name}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="text-left sm:text-right">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Simulated {activeExchange} Market Price
            </p>
            <p className="text-2xl sm:text-3xl font-display font-extrabold font-mono-num text-slate-900 dark:text-white">
              {formatINR(exchangePrice)}
            </p>
            <PriceDelta change={stock.change} changePercent={stock.changePercent} size="sm" />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                dispatch(toggleWatchlist({ symbol: stock.symbol, exchange: activeExchange }))
              }
              className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                isWatchlisted
                  ? 'border-amber-400/50 bg-amber-400/10 text-amber-400'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-amber-400/50'
              }`}
            >
              <Star className={`w-4 h-4 ${isWatchlisted ? 'fill-current' : ''}`} />
              <span>{isWatchlisted ? 'Watchlisted' : 'Watchlist'}</span>
            </button>
            <button
              type="button"
              onClick={() => goToTrade('BUY')}
              className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs sm:text-sm font-bold shadow-lg shadow-emerald-500/20 transition-colors"
            >
              Buy ({activeExchange})
            </button>
            <button
              type="button"
              onClick={() => goToTrade('SELL')}
              className="px-4 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs sm:text-sm font-bold shadow-lg shadow-rose-500/20 transition-colors"
            >
              Sell
            </button>
          </div>
        </div>
      </Card>

      {/* Chart + Market Fundamentals Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 space-y-5 min-w-0">
          <Card className="p-5">
            <InteractiveChartWorkspace
              stock={stock}
              exchange={activeExchange}
              timeframe={timeframe}
              onTimeframeChange={setTimeframe}
              onExchangeChange={switchExchange}
              inlineHeight={390}
              showToolsInline
            />
          </Card>

          {/* Render Option Chain directly below chart ONLY when backend confirms contracts exist for this symbol */}
          {optionSupport.supported && (
            <ChartOptionChainSection
              key={optionSupport.underlying}
              underlying={optionSupport.underlying}
              displayName={stock.name}
              exchange={activeExchange}
              spotPrice={exchangePrice}
            />
          )}
        </div>

        <div className="xl:col-span-4 space-y-5">
          <Card className="p-5 space-y-3">
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
              Session Key Stats ({activeExchange})
            </h2>
            <div className="grid grid-cols-2 gap-3 text-sm">
              {[
                { label: 'Open', value: formatINR(stock.open) },
                { label: 'Previous Close', value: formatINR(stock.prevClose) },
                { label: 'Day High', value: formatINR(stock.high), accent: 'text-emerald-500' },
                { label: 'Day Low', value: formatINR(stock.low), accent: 'text-rose-500' },
                { label: 'Volume', value: formatVolume(stock.volume) },
                { label: 'Market Cap', value: stock.marketCap },
                { label: 'P/E Ratio', value: stock.peRatio },
                { label: 'Exchange', value: activeExchange },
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

          <Card className="p-5">
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-white mb-2">
              Your Position ({stock.symbol} • {activeExchange})
            </h2>
            {holding ? (
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Total Held</span>
                  <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                    {holding.quantity} shares
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Available to Sell</span>
                  <span className="font-mono-num font-semibold text-emerald-500">
                    {availableQty} shares
                  </span>
                </div>
                {holding.reservedQuantity > 0 && (
                  <div className="flex justify-between text-xs text-amber-500">
                    <span>Reserved in Pending Sell</span>
                    <span className="font-mono-num font-semibold">
                      {holding.reservedQuantity} shares
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Avg. Buy Price</span>
                  <span className="font-mono-num font-semibold text-slate-900 dark:text-white">
                    {formatINR(holding.avgPrice)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Unrealized P&amp;L</span>
                  <span
                    className={`font-mono-num font-bold ${
                      exchangePrice >= holding.avgPrice ? 'text-emerald-500' : 'text-rose-500'
                    }`}
                  >
                    {formatINR(
                      mulMoney(subMoney(exchangePrice, holding.avgPrice), holding.quantity),
                      { showSign: true }
                    )}
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                You do not hold any {activeExchange} shares of {stock.symbol} yet.
              </p>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
