import { AlertCircle, CheckCircle2, Clock, ShieldCheck, X } from 'lucide-react';
import { calculateVirtualCharges, formatINR } from '../../utils/formatters';
import { addMoney, mulMoney, subMoney, toPaise } from '../../utils/money';

export default function OrderModal({
  isOpen,
  onClose,
  onConfirm,
  orderDetails,
  availableBalance = 0,
  availableShares = 0,
  marketPrice = 0,
  loading = false,
}) {
  if (!isOpen || !orderDetails) return null;

  const { symbol, exchange, side, orderType, quantity, price } = orderDetails;
  const qty = Math.floor(Number(quantity) || 0);
  const unitPrice = Number(price || 0);
  const invalidInputs = qty <= 0 || unitPrice <= 0;

  const willBePending =
    orderType === 'LIMIT' &&
    ((side === 'BUY' && toPaise(marketPrice) > toPaise(unitPrice)) ||
      (side === 'SELL' && toPaise(marketPrice) < toPaise(unitPrice)));

  const effectiveExecPrice =
    orderType === 'LIMIT' && !willBePending
      ? side === 'BUY'
        ? Math.min(marketPrice, unitPrice)
        : Math.max(marketPrice, unitPrice)
      : unitPrice;

  const orderValue = mulMoney(effectiveExecPrice, qty);
  const charges = calculateVirtualCharges(orderValue);
  const totalWithCharges =
    side === 'BUY'
      ? addMoney(orderValue, charges.total)
      : Math.max(0, subMoney(orderValue, charges.total));

  const insufficientFunds = side === 'BUY' && toPaise(totalWithCharges) > toPaise(availableBalance);
  const insufficientShares = side === 'SELL' && qty > availableShares;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-confirm-title"
    >
      <div className="tv-card w-full max-w-md rounded-2xl p-6 shadow-2xl border border-slate-200 dark:border-slate-700/60">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <span
              className={`px-2.5 py-1 rounded-lg text-xs font-bold uppercase tracking-wide ${
                side === 'BUY'
                  ? 'bg-emerald-500/15 text-emerald-500'
                  : 'bg-rose-500/15 text-rose-500'
              }`}
            >
              {side}
            </span>
            <h3
              id="order-confirm-title"
              className="text-lg font-display font-bold text-slate-900 dark:text-white"
            >
              Confirm Virtual Order
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 p-4 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-500 dark:text-slate-400">Stock &amp; Exchange</span>
            <span className="font-semibold text-slate-900 dark:text-white">
              {symbol} <span className="text-xs text-slate-400">({exchange})</span>
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500 dark:text-slate-400">Order Type</span>
            <span className="font-medium text-slate-800 dark:text-slate-200">{orderType}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500 dark:text-slate-400">Quantity</span>
            <span className="font-mono-num font-semibold text-slate-900 dark:text-white">
              {qty} shares
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500 dark:text-slate-400">
              {orderType === 'LIMIT' ? 'Limit Price' : 'Simulated Market Price'}
            </span>
            <span className="font-mono-num font-semibold text-slate-900 dark:text-white">
              {formatINR(unitPrice)}
            </span>
          </div>
          {orderType === 'LIMIT' && !willBePending && (
            <div className="flex justify-between text-xs text-emerald-500">
              <span>Expected Fill Price</span>
              <span className="font-mono-num font-bold">{formatINR(effectiveExecPrice)}</span>
            </div>
          )}
          <div className="border-t border-slate-200 dark:border-slate-800 pt-2.5 flex justify-between">
            <span className="text-slate-500 dark:text-slate-400">Order Value</span>
            <span className="font-mono-num font-semibold text-slate-900 dark:text-white">
              {formatINR(orderValue)}
            </span>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              Simulated Charges (STT + Exchange + GST)
            </span>
            <span className="font-mono-num text-slate-700 dark:text-slate-300">
              {formatINR(charges.total)}
            </span>
          </div>
          <div className="border-t border-slate-200 dark:border-slate-800 pt-2.5 flex justify-between text-base">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {willBePending
                ? side === 'BUY'
                  ? 'Funds to Reserve'
                  : 'Shares to Reserve'
                : side === 'BUY'
                ? 'Total Virtual Debit'
                : 'Estimated Net Credit'}
            </span>
            <span className="font-mono-num font-bold text-slate-900 dark:text-white">
              {willBePending && side === 'SELL'
                ? `${qty} shares`
                : formatINR(totalWithCharges)}
            </span>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1">
          <span>{side === 'BUY' ? 'Available Virtual Cash' : `Available ${exchange} Shares`}</span>
          <span className="font-mono-num font-semibold text-slate-800 dark:text-slate-200">
            {side === 'BUY' ? formatINR(availableBalance) : `${availableShares} shares`}
          </span>
        </div>

        {willBePending && !invalidInputs && !insufficientFunds && !insufficientShares && (
          <div className="mt-3 flex items-start gap-2 rounded-xl bg-amber-500/10 border border-amber-500/25 p-3 text-xs text-amber-600 dark:text-amber-300">
            <Clock className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Market price ({formatINR(marketPrice)}) has not reached your limit yet. This order
              will be queued as <strong>PENDING</strong> and reserve{' '}
              {side === 'BUY' ? 'virtual funds' : 'shares'} until matched or cancelled.
            </span>
          </div>
        )}

        {(invalidInputs || insufficientFunds || insufficientShares) && (
          <div className="mt-3 flex items-start gap-2 rounded-xl bg-rose-500/10 border border-rose-500/25 p-3 text-xs text-rose-500">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              {invalidInputs
                ? 'Enter a valid whole-number quantity and price greater than ₹0.'
                : insufficientFunds
                ? 'Insufficient virtual balance for this order.'
                : `Insufficient available ${symbol} shares on ${exchange}.`}
            </span>
          </div>
        )}

        <div className="mt-4 flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          <span>Virtual Trading – No Real Money is used or charged.</span>
        </div>

        <div className="mt-5 flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={loading || invalidInputs || insufficientFunds || insufficientShares}
            onClick={onConfirm}
            className={`flex-1 py-2.5 px-4 rounded-xl text-sm font-semibold text-white flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
              side === 'BUY'
                ? 'bg-emerald-500 hover:bg-emerald-600 shadow-lg shadow-emerald-500/25'
                : 'bg-rose-500 hover:bg-rose-600 shadow-lg shadow-rose-500/25'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            {loading ? 'Processing...' : `Confirm ${side}`}
          </button>
        </div>
      </div>
    </div>
  );
}
