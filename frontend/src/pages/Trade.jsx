import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Minus,
  Plus,
  ReceiptText,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useSearchParams } from 'react-router-dom';
import PriceDelta from '../components/common/PriceDelta';
import StockBadge from '../components/common/StockBadge';
import CandlestickChart from '../components/market/CandlestickChart';
import Card from '../components/ui/Card';
import OrderModal from '../components/ui/OrderModal';
import {
  setSelectedExchange,
  setSelectedSymbol,
} from '../redux/features/marketSlice';
import {
  clearOrderError,
  dismissOrderFeedback,
  placePaperOrder,
} from '../redux/features/ordersSlice';
import { generateCandlestickSeries, getStockPrice } from '../services/mockData';
import { calculateVirtualCharges, formatINR } from '../utils/formatters';
import { addMoney, createHoldingKey, mulMoney, subMoney } from '../utils/money';

export default function Trade() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const { stocks, selectedSymbol, selectedExchange } = useSelector((state) => state.market);
  const { availableBalance, reservedBalance } = useSelector((state) => state.wallet);
  const holdings = useSelector((state) => state.portfolio.holdings);
  const { loading, error, lastFeedback } = useSelector((state) => state.orders);

  const paramSymbol = searchParams.get('symbol')?.toUpperCase() || '';
  const paramExchange = searchParams.get('exchange')?.toUpperCase() || '';
  const paramSide = searchParams.get('side')?.toUpperCase() || '';

  const activeExchange =
    paramExchange === 'NSE' || paramExchange === 'BSE' ? paramExchange : selectedExchange;

  const targetSymbol = paramSymbol || selectedSymbol;
  const stock = useMemo(
    () => stocks.find((s) => s.symbol === targetSymbol) || null,
    [stocks, targetSymbol]
  );

  useEffect(() => {
    if (stock?.symbol) {
      dispatch(setSelectedSymbol(stock.symbol));
    }
    if (paramExchange === 'NSE' || paramExchange === 'BSE') {
      dispatch(setSelectedExchange(paramExchange));
    }
  }, [stock?.symbol, paramExchange, dispatch]);

  const [sideOverride, setSideOverride] = useState(null);
  const [orderType, setOrderType] = useState('MARKET');
  const [quantity, setQuantity] = useState('10');
  const [customLimit, setCustomLimit] = useState(null);
  const [timeframe, setTimeframe] = useState('1D');
  const [confirmOpen, setConfirmOpen] = useState(false);

  const side =
    sideOverride !== null ? sideOverride : paramSide === 'SELL' ? 'SELL' : 'BUY';

  if (!stock) {
    return (
      <Card className="p-10 text-center max-w-xl mx-auto my-8 space-y-4">
        <div className="h-14 w-14 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-500 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-7 h-7" />
        </div>
        <h1 className="text-xl font-display font-bold text-slate-900 dark:text-white">
          Invalid Stock Symbol
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Cannot open trade desk for unknown symbol{' '}
          <span className="font-mono-num font-bold">&ldquo;{targetSymbol}&rdquo;</span>.
        </p>
        <div className="flex justify-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/trade?symbol=RELIANCE&exchange=NSE')}
            className="px-4 py-2.5 rounded-xl bg-emerald-500 text-white text-xs font-bold"
          >
            Trade RELIANCE (NSE)
          </button>
          <button
            type="button"
            onClick={() => navigate('/markets')}
            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
          >
            Browse Markets
          </button>
        </div>
      </Card>
    );
  }

  const marketPrice = getStockPrice(stock, activeExchange);
  const holdingKey = createHoldingKey(stock.symbol, activeExchange);
  const holding = holdings.find((h) => createHoldingKey(h.symbol, h.exchange) === holdingKey);
  const availableShares = holding
    ? Math.max(0, holding.quantity - (holding.reservedQuantity || 0))
    : 0;

  const limitPrice =
    customLimit?.key === holdingKey ? customLimit.price : String(marketPrice);

  const candles = generateCandlestickSeries(stock.symbol, timeframe, marketPrice);

  const parsedQty = Math.floor(Number(quantity) || 0);
  const effectivePrice = orderType === 'LIMIT' ? Number(limitPrice || 0) : marketPrice;
  const orderValue = parsedQty > 0 && effectivePrice > 0 ? mulMoney(effectivePrice, parsedQty) : 0;
  const charges = calculateVirtualCharges(orderValue);
  const totalAmount =
    side === 'BUY'
      ? addMoney(orderValue, charges.total)
      : Math.max(0, subMoney(orderValue, charges.total));

  const handleSelectStock = (nextSym) => {
    dispatch(setSelectedSymbol(nextSym));
    dispatch(clearOrderError());
    setSearchParams({ symbol: nextSym, exchange: activeExchange, side }, { replace: true });
  };

  const handleSelectExchange = (nextEx) => {
    dispatch(setSelectedExchange(nextEx));
    dispatch(clearOrderError());
    setSearchParams({ symbol: stock.symbol, exchange: nextEx, side }, { replace: true });
  };

  const handleConfirmOrder = async () => {
    const res = await dispatch(
      placePaperOrder({
        symbol: stock.symbol,
        exchange: activeExchange,
        side,
        orderType,
        quantity: Number(quantity),
        limitPrice: effectivePrice,
      })
    );
    if (!res.error) {
      setConfirmOpen(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white">
            Paper Trading Desk
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Simulate NSE &amp; BSE Market and Limit orders with virtual capital.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('/orders')}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl tv-card text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500/40 transition-colors"
        >
          <ReceiptText className="w-4 h-4 text-emerald-500" />
          <span>Orders &amp; Transactions</span>
        </button>
      </div>

      {/* Feedback Banner */}
      {lastFeedback && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl border text-sm ${
            lastFeedback.status === 'PENDING'
              ? 'bg-amber-500/12 border-amber-500/35 text-amber-600 dark:text-amber-300'
              : 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {lastFeedback.status === 'PENDING' ? (
              <Clock className="w-5 h-5 text-amber-500 shrink-0" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
            )}
            <span>
              <strong>
                {lastFeedback.status === 'PENDING' ? 'Limit Order Pending:' : 'Order Executed:'}
              </strong>{' '}
              {lastFeedback.side} {lastFeedback.quantity} shares of {lastFeedback.symbol} (
              {lastFeedback.exchange}) at {formatINR(lastFeedback.price)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/orders')}
              className="text-xs font-semibold underline"
            >
              View Order →
            </button>
            <button
              type="button"
              onClick={() => dispatch(dismissOrderFeedback())}
              className="text-xs opacity-75 hover:opacity-100 ml-2"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Stock Selector + Chart */}
        <Card className="xl:col-span-7 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <StockBadge
                symbol={stock.symbol}
                shortCode={stock.shortCode}
                badgeBg={stock.badgeBg}
                size="lg"
              />
              <div>
                <select
                  aria-label="Select stock to trade"
                  value={stock.symbol}
                  onChange={(e) => handleSelectStock(e.target.value)}
                  className="font-display font-bold text-base sm:text-lg bg-transparent text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                >
                  {stocks.map((s) => (
                    <option
                      key={s.symbol}
                      value={s.symbol}
                      className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                    >
                      {s.symbol} — {s.name}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-xs text-slate-500 dark:text-slate-400">{stock.sector}</span>
                  <span className="text-slate-400">•</span>
                  <div className="inline-flex gap-1">
                    {['NSE', 'BSE'].map((ex) => (
                      <button
                        key={ex}
                        type="button"
                        onClick={() => handleSelectExchange(ex)}
                        className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors ${
                          activeExchange === ex
                            ? 'bg-emerald-500 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                        }`}
                      >
                        {ex}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="text-right">
              <p className="text-2xl font-display font-extrabold font-mono-num text-slate-900 dark:text-white">
                {formatINR(marketPrice)}
              </p>
              <PriceDelta change={stock.change} changePercent={stock.changePercent} size="xs" />
            </div>
          </div>

          <div className="flex items-center gap-1.5 border-y border-slate-200/70 dark:border-slate-800/70 py-2.5">
            {['15m', '1h', '1D', '1W', '1M'].map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                  timeframe === tf
                    ? 'bg-sky-500/20 text-sky-600 dark:text-sky-300 border border-sky-500/40'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          <CandlestickChart candles={candles} height={350} showVolume showSMA />
        </Card>

        {/* Right: Full Order Ticket */}
        <Card className="xl:col-span-5 p-5 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-[#0b1222] border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setSideOverride('BUY');
                  dispatch(clearOrderError());
                }}
                className={`py-2.5 rounded-lg text-sm font-bold transition-all ${
                  side === 'BUY'
                    ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/25'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Buy {stock.symbol}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSideOverride('SELL');
                  dispatch(clearOrderError());
                }}
                className={`py-2.5 rounded-lg text-sm font-bold transition-all ${
                  side === 'SELL'
                    ? 'bg-rose-500 text-white shadow-md shadow-rose-500/25'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Sell {stock.symbol}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {['MARKET', 'LIMIT'].map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setOrderType(type)}
                  className={`py-2 rounded-xl text-xs font-bold border transition-all ${
                    orderType === type
                      ? 'border-emerald-500/60 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                      : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {type === 'MARKET' ? 'Market Order' : 'Limit Order'}
                </button>
              ))}
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="trade-qty" className="font-medium text-slate-600 dark:text-slate-300">
                  Quantity ({activeExchange} Shares)
                </label>
                <span className="text-slate-400 font-mono-num">
                  Avail: {availableShares}
                  {holding?.reservedQuantity ? ` (${holding.reservedQuantity} resv)` : ''}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-slate-100 dark:bg-[#0b1222] border border-slate-200 dark:border-slate-700/80 p-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setQuantity((q) => String(Math.max(1, (parseInt(q, 10) || 1) - 1)))
                  }
                  aria-label="Decrease quantity"
                  className="h-10 w-10 rounded-lg flex items-center justify-center hover:bg-slate-200 dark:hover:bg-slate-800"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  id="trade-qty"
                  type="number"
                  min="1"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-28 text-center bg-transparent font-mono-num font-bold text-lg text-slate-900 dark:text-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() =>
                    setQuantity((q) => String((parseInt(q, 10) || 0) + 1))
                  }
                  aria-label="Increase quantity"
                  className="h-10 w-10 rounded-lg flex items-center justify-center hover:bg-slate-200 dark:hover:bg-slate-800"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <div className="flex items-center gap-2 mt-2">
                {[1, 5, 10, 25, 50].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setQuantity(String(preset))}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 hover:bg-emerald-500/15 text-[11px] font-mono-num font-semibold text-slate-600 dark:text-slate-300"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {orderType === 'LIMIT' && (
              <div>
                <label
                  htmlFor="trade-limit-price"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  Limit Price (₹) — {side === 'BUY' ? `Market: ${formatINR(marketPrice)}` : `Market: ${formatINR(marketPrice)}`}
                </label>
                <input
                  id="trade-limit-price"
                  type="number"
                  step="0.05"
                  min="0.05"
                  value={limitPrice}
                  onChange={(e) =>
                    setCustomLimit({ key: holdingKey, price: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-[#0b1222] border border-slate-200 dark:border-slate-700/80 font-mono-num font-bold text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                />
              </div>
            )}

            <div className="rounded-xl bg-slate-50 dark:bg-[#0b1222]/80 border border-slate-200 dark:border-slate-800 p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Estimated Order Value</span>
                <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                  {formatINR(orderValue)}
                </span>
              </div>
              <div className="flex justify-between text-slate-500 dark:text-slate-400">
                <span>Simulated Brokerage</span>
                <span className="font-mono-num">{formatINR(charges.brokerage)}</span>
              </div>
              <div className="flex justify-between text-slate-500 dark:text-slate-400">
                <span>Simulated STT &amp; Exchange Fees + GST</span>
                <span className="font-mono-num">
                  {formatINR(addMoney(charges.stt, addMoney(charges.exchangeFee, charges.gst)))}
                </span>
              </div>
              <div className="border-t border-slate-200 dark:border-slate-800 pt-2 flex justify-between text-sm">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {side === 'BUY' ? 'Total Virtual Debit' : 'Estimated Net Credit'}
                </span>
                <span className="font-mono-num font-extrabold text-slate-900 dark:text-white">
                  {formatINR(totalAmount)}
                </span>
              </div>
              <div className="flex justify-between pt-1">
                <span className="text-slate-500 dark:text-slate-400">Available Virtual Cash</span>
                <span className="font-mono-num font-bold text-emerald-500">
                  {formatINR(availableBalance)}
                </span>
              </div>
              {reservedBalance > 0 && (
                <div className="flex justify-between text-[11px] text-amber-500">
                  <span>Reserved in Pending Buy Orders</span>
                  <span className="font-mono-num font-semibold">{formatINR(reservedBalance)}</span>
                </div>
              )}
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-500">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Virtual Trading – No Real Money is used.</span>
            </div>
            <button
              type="button"
              onClick={() => {
                dispatch(clearOrderError());
                setConfirmOpen(true);
              }}
              className={`w-full py-3.5 rounded-xl font-bold text-sm text-white shadow-lg transition-all ${
                side === 'BUY'
                  ? 'bg-emerald-500 hover:bg-emerald-600 shadow-emerald-500/25'
                  : 'bg-rose-500 hover:bg-rose-600 shadow-rose-500/25'
              }`}
            >
              Review {side} Order ({stock.symbol} • {activeExchange})
            </button>
          </div>
        </Card>
      </div>

      <OrderModal
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleConfirmOrder}
        loading={loading}
        availableBalance={availableBalance}
        availableShares={availableShares}
        marketPrice={marketPrice}
        orderDetails={{
          symbol: stock.symbol,
          exchange: activeExchange,
          side,
          orderType,
          quantity: Number(quantity),
          price: effectivePrice,
        }}
      />
    </div>
  );
}
