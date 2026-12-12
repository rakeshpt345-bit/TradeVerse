import { TrendingUp, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { setWalletState } from '../../redux/features/walletSlice';
import { optionsService } from '../../services/optionsService';
import { calculateVirtualCharges, formatINR } from '../../utils/formatters';
import Card from '../ui/Card';

/**
 * Reusable canonical Option Order & Exit Ticket backed strictly by backend execution.
 * Computes preview estimates only; never sends or trusts frontend execution prices.
 */
export default function OptionOrderTicket({
  ticket,
  chainLotSize = 75,
  liveQuote = null,
  onClose,
  onSuccess,
  onError,
}) {
  const dispatch = useDispatch();
  const availableBalance = useSelector((state) => state.wallet.availableBalance);

  const activeQuote = liveQuote || ticket?.quote;
  const lotUnit = activeQuote?.lotSize || chainLotSize || 75;

  const initialOrderType = ticket?.initialOrderType || 'MARKET';
  const initialQty =
    ticket?.initialQuantity ?? (ticket?.side === 'SELL' ? ticket?.maxQuantity || lotUnit : lotUnit);

  const initialBid = Number(activeQuote?.bid ?? activeQuote?.ltp ?? 0);
  const initialAsk = Number(activeQuote?.ask ?? activeQuote?.ltp ?? 0);

  const [orderType, setOrderType] = useState(initialOrderType);
  const [quantity, setQuantity] = useState(initialQty);
  const [limitPrice, setLimitPrice] = useState(() => {
    if (initialOrderType === 'STOP_LIMIT' && initialBid > 0) {
      return String(Math.max(0.05, Number((initialBid * 0.88).toFixed(2))));
    }
    const base = ticket?.side === 'BUY' ? initialAsk : initialBid;
    return base > 0 ? String(base) : '';
  });
  const [triggerPrice, setTriggerPrice] = useState(() => {
    if ((initialOrderType === 'STOP_LOSS' || initialOrderType === 'STOP_LIMIT') && initialBid > 0) {
      return String(Math.max(0.05, Number((initialBid * 0.9).toFixed(2))));
    }
    if (initialOrderType === 'TARGET' && initialBid > 0) {
      return String(Number((initialBid * 1.15).toFixed(2)));
    }
    return '';
  });
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState('');

  const availableTicketOrderTypes =
    ticket?.side === 'BUY'
      ? ['MARKET', 'LIMIT']
      : ['MARKET', 'LIMIT', 'STOP_LOSS', 'STOP_LIMIT', 'TARGET'];

  const handleOrderTypeSelect = (nextType) => {
    setOrderType(nextType);
    setLocalError('');
    if ((nextType === 'STOP_LOSS' || nextType === 'STOP_LIMIT') && !triggerPrice && initialBid > 0) {
      const sl = Math.max(0.05, Number((initialBid * 0.9).toFixed(2)));
      setTriggerPrice(String(sl));
      if (nextType === 'STOP_LIMIT') {
        setLimitPrice(String(Math.max(0.05, Number((sl * 0.98).toFixed(2)))));
      }
    } else if (nextType === 'TARGET' && !triggerPrice && initialBid > 0) {
      setTriggerPrice(String(Number((initialBid * 1.15).toFixed(2))));
    } else if (nextType === 'LIMIT' && !limitPrice) {
      const ref = ticket?.side === 'BUY' ? initialAsk : initialBid;
      if (ref > 0) setLimitPrice(String(ref));
    }
  };

  const estimatedReferencePrice = useMemo(() => {
    if (!ticket) return 0;
    if (orderType === 'LIMIT' || orderType === 'STOP_LIMIT') {
      return Number(limitPrice) || 0;
    }
    if (orderType === 'STOP_LOSS' || orderType === 'TARGET') {
      return Number(triggerPrice) || 0;
    }
    return ticket.side === 'BUY'
      ? Number(activeQuote?.ask ?? activeQuote?.ltp ?? 0)
      : Number(activeQuote?.bid ?? activeQuote?.ltp ?? 0);
  }, [ticket, orderType, limitPrice, triggerPrice, activeQuote]);

  const estimatedOrderValue = useMemo(() => {
    const q = Math.max(0, Number(quantity) || 0);
    return Number((q * estimatedReferencePrice).toFixed(2));
  }, [quantity, estimatedReferencePrice]);

  const estimatedCharges = useMemo(
    () => calculateVirtualCharges(estimatedOrderValue, 0),
    [estimatedOrderValue]
  );

  if (!ticket) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanQty = Math.floor(Number(quantity));
    if (!Number.isFinite(cleanQty) || cleanQty <= 0) {
      setLocalError('Quantity must be a positive whole number.');
      return;
    }
    if (ticket.side === 'SELL' && ticket.maxQuantity && cleanQty > ticket.maxQuantity) {
      setLocalError(`Exit quantity exceeds available quantity (${ticket.maxQuantity}).`);
      return;
    }
    if ((orderType === 'LIMIT' || orderType === 'STOP_LIMIT') && !(Number(limitPrice) > 0)) {
      setLocalError('Limit price must be positive.');
      return;
    }
    if (
      (orderType === 'STOP_LOSS' || orderType === 'STOP_LIMIT' || orderType === 'TARGET') &&
      !(Number(triggerPrice) > 0)
    ) {
      setLocalError('Trigger price must be positive.');
      return;
    }

    setSubmitting(true);
    setLocalError('');
    onError?.('');

    try {
      let res;
      if (ticket.mode === 'EXIT' && (orderType === 'MARKET' || orderType === 'LIMIT')) {
        res = await optionsService.exitOptionPosition(ticket.positionId, {
          quantity: cleanQty,
          orderType,
          limitPrice: orderType === 'LIMIT' ? Number(limitPrice) : undefined,
        });
      } else {
        res = await optionsService.placeOptionOrder({
          underlying: ticket.underlying,
          expiryDate: ticket.expiryDate,
          strikePrice: ticket.strikePrice,
          optionType: ticket.optionType,
          side: ticket.side,
          orderType,
          quantity: cleanQty,
          limitPrice:
            orderType === 'LIMIT' || orderType === 'STOP_LIMIT' ? Number(limitPrice) : undefined,
          triggerPrice:
            orderType === 'STOP_LOSS' || orderType === 'STOP_LIMIT' || orderType === 'TARGET'
              ? Number(triggerPrice)
              : undefined,
        });
      }

      if (res?.wallet) {
        dispatch(setWalletState(res.wallet));
      }
      onSuccess?.(res, { cleanQty, side: ticket.side });
    } catch (err) {
      const msg = err.message || 'Option order could not be placed.';
      setLocalError(msg);
      onError?.(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="p-4 sm:p-5 space-y-4 border-2 border-[#00B386]/40">
      <div className="flex items-start justify-between gap-2">
        <div>
          <span
            className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold mb-1 ${
              ticket.side === 'BUY'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-500/15 text-rose-600'
            }`}
          >
            {ticket.side === 'BUY' ? 'BUY LONG OPTION' : 'CLOSE LONG OPTION'}
          </span>
          <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">
            {activeQuote?.contractSymbol ||
              `${ticket.underlying} ${ticket.strikePrice} ${ticket.optionType}`}
          </h3>
          <p className="text-[11px] text-slate-500 font-mono-num mt-0.5">
            Bid ₹{Number(activeQuote?.bid ?? 0).toFixed(2)} • Ask ₹
            {Number(activeQuote?.ask ?? 0).toFixed(2)} • LTP ₹
            {Number(activeQuote?.ltp ?? 0).toFixed(2)}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          aria-label="Close option ticket"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {localError && (
        <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
          {localError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {availableTicketOrderTypes.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => handleOrderTypeSelect(t)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                orderType === t
                  ? 'border-[#00B386] bg-[#E6FAF4] dark:bg-emerald-500/15 text-[#00B386]'
                  : 'border-slate-200 dark:border-slate-700 text-slate-500'
              }`}
            >
              {t.replace('_', ' ')}
            </button>
          ))}
        </div>

        <div>
          <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            <span>Quantity (1 lot = {lotUnit} units)</span>
            {ticket.maxQuantity ? (
              <span className="text-[11px] text-slate-400">Avail: {ticket.maxQuantity}</span>
            ) : null}
          </div>
          <input
            type="number"
            min={1}
            max={ticket.maxQuantity || undefined}
            value={quantity}
            onChange={(e) => setQuantity(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono-num"
          />
          <div className="flex flex-wrap gap-1.5 mt-1.5">
            <button
              type="button"
              onClick={() => setQuantity(lotUnit)}
              className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold cursor-pointer"
            >
              1 Lot ({lotUnit})
            </button>
            <button
              type="button"
              onClick={() => setQuantity(lotUnit * 2)}
              className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold cursor-pointer"
            >
              2 Lots ({lotUnit * 2})
            </button>
            {ticket.maxQuantity ? (
              <>
                <button
                  type="button"
                  onClick={() => setQuantity(Math.max(1, Math.floor(ticket.maxQuantity / 2)))}
                  className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold cursor-pointer"
                >
                  Half ({Math.max(1, Math.floor(ticket.maxQuantity / 2))})
                </button>
                <button
                  type="button"
                  onClick={() => setQuantity(ticket.maxQuantity)}
                  className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold cursor-pointer"
                >
                  Max ({ticket.maxQuantity})
                </button>
              </>
            ) : null}
          </div>
        </div>

        {(orderType === 'STOP_LOSS' || orderType === 'STOP_LIMIT' || orderType === 'TARGET') && (
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {orderType === 'TARGET' ? 'Target Trigger Bid (₹)' : 'Stop Trigger Bid (₹)'}
            </label>
            <input
              type="number"
              step="0.05"
              min="0.05"
              value={triggerPrice}
              onChange={(e) => setTriggerPrice(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono-num"
              required
            />
          </div>
        )}

        {(orderType === 'LIMIT' || orderType === 'STOP_LIMIT') && (
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Limit Premium (₹)
            </label>
            <input
              type="number"
              step="0.05"
              min="0.05"
              value={limitPrice}
              onChange={(e) => setLimitPrice(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono-num"
              required
            />
          </div>
        )}

        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 text-xs space-y-1 font-mono-num">
          <div className="flex justify-between">
            <span className="text-slate-500">Execution Side</span>
            <strong>{ticket.side === 'BUY' ? 'Ask Price (Server)' : 'Bid Price (Server)'}</strong>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Est. Order Value</span>
            <strong>{formatINR(estimatedOrderValue)}</strong>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Est. Sim Charges</span>
            <strong>{formatINR(estimatedCharges)}</strong>
          </div>
          <div className="flex justify-between border-t border-slate-200 dark:border-slate-800 pt-1">
            <span className="text-slate-500">Available Virtual Cash</span>
            <strong className="text-[#00B386]">{formatINR(availableBalance)}</strong>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className={`w-full py-2.5 rounded-xl text-xs font-bold text-white flex items-center justify-center gap-2 cursor-pointer ${
            ticket.side === 'BUY' ? 'bg-[#00B386] hover:bg-[#009973]' : 'bg-rose-500 hover:bg-rose-600'
          } disabled:opacity-60`}
        >
          <TrendingUp className="w-4 h-4" />
          <span>
            {submitting
              ? 'Submitting...'
              : `${ticket.side === 'BUY' ? 'Buy' : 'Exit'} ${ticket.optionType} (${quantity} qty)`}
          </span>
        </button>
      </form>
    </Card>
  );
}
