import { useEffect, useMemo, useRef, useState } from 'react';
import { marketService } from '../services/marketService.js';
import {
  BACKEND_SUPPORTED_TIMEFRAMES,
  INDEX_SUPPORTED_TIMEFRAMES,
} from '../utils/constants.js';

function classifyErrorType(err) {
  if (!err) return 'NONE';
  if (err.code === 'TIMEFRAME_UNSUPPORTED' || err.status === 400) {
    return 'UNSUPPORTED_TIMEFRAME';
  }
  if (
    err.isNotFound ||
    err.status === 404 ||
    err.code === 'STOCK_NOT_FOUND' ||
    err.code === 'INDEX_NOT_FOUND'
  ) {
    return 'NOT_FOUND';
  }
  if (err.isRateLimited || err.status === 429 || err.code === 'RATE_LIMITED') {
    return 'RATE_LIMITED';
  }
  if (err.isNetworkError || err.status === undefined) {
    return 'NETWORK';
  }
  return 'SERVER';
}

export function buildCandleCacheKey({ mode = 'stock', symbol = '', exchange = 'NSE', timeframe = '1D' }) {
  const normalizedSymbol = String(symbol || '').trim().toUpperCase();
  const normalizedExchange = String(exchange || 'NSE').trim().toUpperCase();
  return `${mode}:${normalizedSymbol}:${normalizedExchange}:${timeframe}`;
}

export function updateCandleCacheOnSuccess(
  cacheByKey,
  cacheKey,
  candles,
  dataSource = 'SIMULATED'
) {
  return {
    ...cacheByKey,
    [cacheKey]: {
      candles: Array.isArray(candles) ? candles : [],
      dataSource,
    },
  };
}

export function updateCandleCacheOnError(cacheByKey, cacheKey, errorType) {
  if (errorType === 'NOT_FOUND' && cacheByKey[cacheKey]) {
    const next = { ...cacheByKey };
    delete next[cacheKey];
    return next;
  }
  return cacheByKey;
}

export function useStockCandles({
  symbol,
  timeframe = '1D',
  exchange = 'NSE',
  livePrice,
  mode = 'stock',
  initialCandles = null,
}) {
  const normalizedSymbol = String(symbol || '').trim().toUpperCase();
  // Cache identity strictly includes mode, symbol, exchange AND timeframe so 1D never masquerades as 1W/1M
  const cacheKey = buildCandleCacheKey({ mode, symbol: normalizedSymbol, exchange, timeframe });

  const [cacheByKey, setCacheByKey] = useState({});
  const [loading, setLoading] = useState(false);
  const [unsupportedMessage, setUnsupportedMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [errorType, setErrorType] = useState('NONE');
  const [retryCounter, setRetryCounter] = useState(0);

  const latestPriceRef = useRef(livePrice);
  const initialCandlesRef = useRef(initialCandles);
  useEffect(() => {
    latestPriceRef.current = livePrice;
    initialCandlesRef.current = initialCandles;
  }, [livePrice, initialCandles]);

  useEffect(() => {
    let active = true;

    async function load() {
      if (!normalizedSymbol) {
        setUnsupportedMessage('');
        setErrorMessage('');
        setErrorType('NONE');
        setLoading(false);
        return;
      }

      const supportedList =
        mode === 'index' ? INDEX_SUPPORTED_TIMEFRAMES : BACKEND_SUPPORTED_TIMEFRAMES;

      if (!supportedList.includes(timeframe)) {
        setUnsupportedMessage(
          `Historical "${timeframe}" data is not available from the current market data provider.`
        );
        setErrorMessage('');
        setErrorType('UNSUPPORTED_TIMEFRAME');
        setLoading(false);
        return;
      }

      setUnsupportedMessage('');
      setErrorMessage('');
      setErrorType('NONE');

      // Reuse already-fetched 1D candles from IndexDetails / StockDetails strictly for the 1D cacheKey
      if (
        retryCounter === 0 &&
        timeframe === '1D' &&
        Array.isArray(initialCandlesRef.current) &&
        initialCandlesRef.current.length > 0
      ) {
        setCacheByKey((prev) =>
          updateCandleCacheOnSuccess(
            prev,
            cacheKey,
            initialCandlesRef.current,
            'SIMULATED'
          )
        );
        setLoading(false);
        return;
      }

      setLoading(true);

      try {
        const res =
          mode === 'index'
            ? await marketService.getIndexCandles(
                normalizedSymbol,
                timeframe,
                latestPriceRef.current,
                { force: retryCounter > 0 }
              )
            : await marketService.getCandles(
                normalizedSymbol,
                timeframe,
                exchange,
                latestPriceRef.current,
                { force: retryCounter > 0 }
              );
        if (!active) return;
        setCacheByKey((prev) =>
          updateCandleCacheOnSuccess(prev, cacheKey, res?.candles, res?.source || 'SIMULATED')
        );
      } catch (err) {
        if (!active) return;
        const kind = classifyErrorType(err);
        setErrorType(kind);
        if (kind === 'UNSUPPORTED_TIMEFRAME') {
          setUnsupportedMessage(
            err.message ||
              `Historical "${timeframe}" data is not supported by the current market feed.`
          );
        } else {
          setCacheByKey((prev) => updateCandleCacheOnError(prev, cacheKey, kind));
          const retryHint = err.retryAfterSeconds ? ` Retry in ~${err.retryAfterSeconds}s.` : '';
          setErrorMessage(
            kind === 'RATE_LIMITED'
              ? `Chart feed rate-limited (${err.rateLimitScope || 'MARKET_READ'}).${retryHint}`
              : err.message || 'Unable to load chart candles.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [normalizedSymbol, timeframe, exchange, mode, cacheKey, retryCounter]);

  const activeCacheEntry = cacheByKey[cacheKey] || null;

  // Reflect live tick / socket updates strictly on the latest candle without creating fake historical bars
  const candles = useMemo(() => {
    const baseCandles = activeCacheEntry?.candles || [];
    if (baseCandles.length === 0) return [];
    const price = Number(livePrice);
    if (!Number.isFinite(price) || price <= 0) return baseCandles;

    const updated = [...baseCandles];
    const last = updated[updated.length - 1];
    updated[updated.length - 1] = {
      ...last,
      close: Number(price.toFixed(2)),
      high: Number(Math.max(last.high, price).toFixed(2)),
      low: Number(Math.min(last.low, price).toFixed(2)),
    };
    return updated;
  }, [activeCacheEntry, livePrice]);

  return {
    candles,
    loading,
    unsupportedMessage,
    errorMessage,
    errorType,
    dataSource: activeCacheEntry?.dataSource || 'SIMULATED',
    retry: () => setRetryCounter((c) => c + 1),
  };
}
