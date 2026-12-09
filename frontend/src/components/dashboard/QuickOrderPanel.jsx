import { AlertCircle, Minus, Plus, ShoppingCart } from 'lucide-react';
import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { clearOrderError, placePaperOrder } from '../../redux/features/ordersSlice';
import { getStockPrice } from '../../services/mockData';
import { calculateVirtualCharges, formatINR } from '../../utils/formatters';
import { createHoldingKey, mulMoney } from '../../utils/money';
import Card from '../ui/Card';
import OrderModal from '../ui/OrderModal';

export default function QuickOrderPanel() {
  const dispatch = useDispatch();
  const { stocks, selectedSymbol, selectedExchange } = useSelector((state) => state.market);
  const availableBalance = useSelector((state) => state.wallet.availableBalance);
  const holdings = useSelector((state) => state.portfolio.holdings);
  const { loading, error } = useSelector((state) => state.orders);

  const stock = stocks.find((s) => s.symbol === selectedSymbol) || stocks[0] || null;
  const [side, setSide] = useState('BUY');
  const [orderType, setOrderType] = useState('MARKET');
  const [quantity, setQuantity] = useState('10');
  const [customLimit, setCustomLimit] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (!stock) {
    return (
      <Card className="p-5 flex items-center justify-center min-h-[380px] text-sm text-slate-400">
        Loading order panel...
      </Card>
    );
  }

  const marketPrice = getStockPrice(stock, selectedExchange);
  const holdingKey = createHoldingKey(stock.symbol, selectedExchange);
  const existingHolding = holdings.find(
    (h) => createHoldingKey(h.symbol, h.exchange) === holdingKey
  );
  const availableShares = existingHolding
    ? Math.max(0, existingHolding.quantity - (existingHolding.reservedQuantity || 0))
    : 0;

  const limitPrice =
    customLimit?.key === holdingKey ? customLimit.price : String(marketPrice);
  const parsedQty = Math.floor(Number(quantity) || 0);
  const effectivePrice = orderType === 'LIMIT' ? Number(limitPrice || 0) : marketPrice;
  const estimatedValue = parsedQty > 0 && effectivePrice > 0 ? mulMoney(effectivePrice, parsedQty) : 0;
  const charges = calculateVirtualCharges(estimatedValue);

  const handleSubmitOrder = async () => {
    const result = await dispatch(
      placePaperOrder({
        symbol: stock.symbol,
        exchange: selectedExchange,
        side,
        orderType,
        quantity: Number(quantity),
        limitPrice: effectivePrice,
      })
    );
    if (!result.error) {
      setConfirmOpen(false);
    }
  };

  return (
    <Card className="p-4 sm:p-5 flex flex-col justify-between h-full">
      <div className="space-y-4">
        {/* Buy / Sell Segmented Control */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#0b1222] border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              setSide('BUY');
              dispatch(clearOrderError());
            }}
            className={`py-2 rounded-lg text-sm font-bold transition-all ${
              side === 'BUY'
                ? 'bg-[#00B386] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Buy
          </button>
          <button
            type="button"
            onClick={() => {
              setSide('SELL');
              dispatch(clearOrderError());
            }}
            className={`py-2 rounded-lg text-sm font-bold transition-all ${
              side === 'SELL'
                ? 'bg-rose-500 text-white shadow-md shadow-rose-500/25'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Sell
          </button>
        </div>

        {/* Market / Limit Toggle */}
        <div className="grid grid-cols-2 gap-2">
          {['MARKET', 'LIMIT'].map((type) => {
            const active = orderType === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => setOrderType(type)}
                className={`py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                  active
                    ? 'border-emerald-500/60 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                    : 'border-slate-200 dark:border-slate-700/70 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {type === 'MARKET' ? 'Market' : 'Limit'}
              </button>
            );
          })}
        </div>

        {/* Quantity Stepper */}
        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <label htmlFor="quick-qty" className="text-slate-500 dark:text-slate-400 font-medium">
              Quantity ({selectedExchange})
            </label>
            <span className="text-[11px] text-slate-400 font-mono-num">
              Avail: {availableShares}
            </span>
          </div>
          <div className="flex items-center justify-between rounded-xl bg-slate-100 dark:bg-[#0b1222] border border-slate-200 dark:border-slate-700/80 p-1">
            <button
              type="button"
              onClick={() =>
                setQuantity((q) => String(Math.max(1, (parseInt(q, 10) || 1) - 1)))
              }
              aria-label="Decrease quantity"
              className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
            >
              <Minus className="w-4 h-4" />
            </button>
            <input
              id="quick-qty"
              type="number"
              min="1"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-20 text-center bg-transparent font-mono-num font-bold text-base text-slate-900 dark:text-white focus:outline-none"
            />
            <button
              type="button"
              onClick={() =>
                setQuantity((q) => String((parseInt(q, 10) || 0) + 1))
              }
              aria-label="Increase quantity"
              className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Limit Price Input */}
        {orderType === 'LIMIT' && (
          <div>
            <label
              htmlFor="quick-limit-price"
              className="block text-xs text-slate-500 dark:text-slate-400 font-medium mb-1.5"
            >
              Limit Price (₹)
            </label>
            <input
              id="quick-limit-price"
              type="number"
              step="0.05"
              min="0.05"
              value={limitPrice}
              onChange={(e) =>
                setCustomLimit({ key: holdingKey, price: e.target.value })
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#0b1222] border border-slate-200 dark:border-slate-700/80 font-mono-num font-semibold text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
          </div>
        )}

        {/* Estimated Value & Charges */}
        <div className="space-y-1.5 pt-1 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-slate-500 dark:text-slate-400">Estimated Value</span>
            <span className="font-mono-num font-bold text-sm text-slate-900 dark:text-white">
              {formatINR(estimatedValue)}
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-400">Est. Virtual Charges</span>
            <span className="font-mono-num text-slate-500 dark:text-slate-400">
              {formatINR(charges.total)}
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-400">Virtual Cash</span>
            <span className="font-mono-num text-emerald-600 dark:text-emerald-400 font-medium">
              {formatINR(availableBalance)}
            </span>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-xl bg-rose-500/10 border border-rose-500/30 p-2.5 text-[11px] text-rose-500">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Primary Action CTA */}
      <button
        type="button"
        onClick={() => {
          dispatch(clearOrderError());
          setConfirmOpen(true);
        }}
        className={`mt-4 w-full py-3 rounded-xl font-bold text-sm text-white flex items-center justify-center gap-2 transition-all shadow-sm ${
          side === 'BUY'
            ? 'bg-[#00B386] hover:bg-[#009E76]'
            : 'bg-rose-500 hover:bg-rose-600'
        }`}
      >
        <ShoppingCart className="w-4 h-4" />
        <span>{side === 'BUY' ? 'Buy Now' : 'Sell Now'}</span>
      </button>

      <OrderModal
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleSubmitOrder}
        loading={loading}
        availableBalance={availableBalance}
        availableShares={availableShares}
        marketPrice={marketPrice}
        orderDetails={{
          symbol: stock.symbol,
          exchange: selectedExchange,
          side,
          orderType,
          quantity: Number(quantity),
          price: effectivePrice,
        }}
      />
    </Card>
  );
}
