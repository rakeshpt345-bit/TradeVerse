import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import Card from '../components/ui/Card';
import { setWalletState } from '../redux/features/walletSlice';
import { buildModifyOptionOrderUpdates, optionsService } from '../services/optionsService';
import { marketSocketService } from '../services/socketService';
import {
  calculateVirtualCharges,
  formatINR,
  formatNumber,
  formatTimestamp,
  formatVolume,
} from '../utils/formatters';

const DEFAULT_UNDERLYINGS = [
  { id: 'NIFTY50', displayName: 'NIFTY 50', exchange: 'NSE', lotSize: 75, strikeStep: 50 },
  { id: 'BANKNIFTY', displayName: 'BANKNIFTY', exchange: 'NSE', lotSize: 30, strikeStep: 100 },
  { id: 'SENSEX', displayName: 'SENSEX', exchange: 'BSE', lotSize: 10, strikeStep: 100 },
];

const EMPTY_ACCOUNT = {
  openPositions: [],
  closedPositions: [],
  positions: [],
  orders: [],
  pendingOrders: [],
  orderHistory: [],
  summary: { openCount: 0, closedCount: 0, unrealizedPnL: 0, realizedPnL: 0, totalPnL: 0 },
};

const MODIFIABLE_STATUSES = new Set(['PENDING', 'TRIGGERED', 'PARTIALLY_FILLED']);

function deriveOrderLists(acct) {
  const orders = acct?.orders || [];
  const pendingOrders =
    acct?.pendingOrders || orders.filter((o) => MODIFIABLE_STATUSES.has(o.status));
  const orderHistory =
    acct?.orderHistory || orders.filter((o) => !MODIFIABLE_STATUSES.has(o.status));
  const openPositions =
    acct?.openPositions || (acct?.positions || []).filter((p) => p.status === 'OPEN');
  return { orders, pendingOrders, orderHistory, openPositions };
}

export default function Options() {
  const dispatch = useDispatch();
  const availableBalance = useSelector((state) => state.wallet.availableBalance);
  const reservedBalance = useSelector((state) => state.wallet.reservedBalance);

  const [underlyings, setUnderlyings] = useState(DEFAULT_UNDERLYINGS);
  const [underlying, setUnderlying] = useState('NIFTY50');
  const [selectedExpiry, setSelectedExpiry] = useState('');
  const [chain, setChain] = useState(null);
  const [accountState, setAccountState] = useState(EMPTY_ACCOUNT);
  const [loadingChain, setLoadingChain] = useState(true);
  const [activeTab, setActiveTab] = useState('CHAIN'); // CHAIN | POSITIONS | PENDING | HISTORY

  // Order ticket state
  const [ticket, setTicket] = useState(null);
  const [orderType, setOrderType] = useState('MARKET');
  const [quantity, setQuantity] = useState(75);
  const [limitPrice, setLimitPrice] = useState('');
  const [triggerPrice, setTriggerPrice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Inline pending order modify state
  const [editingOrderId, setEditingOrderId] = useState(null);
  const [editQty, setEditQty] = useState('');
  const [editLimitPrice, setEditLimitPrice] = useState('');
  const [editTriggerPrice, setEditTriggerPrice] = useState('');
  const [savingModify, setSavingModify] = useState(false);

  const [feedback, setFeedback] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const { pendingOrders, orderHistory, openPositions } = useMemo(
    () => deriveOrderLists(accountState),
    [accountState]
  );

  const applyAccountResponse = useCallback(
    (res) => {
      if (!res) return;
      setAccountState({
        openPositions: res.openPositions || [],
        closedPositions: res.closedPositions || [],
        positions: res.positions || res.openPositions || [],
        orders: res.orders || [],
        pendingOrders: res.pendingOrders || [],
        orderHistory: res.orderHistory || [],
        summary: {
          openCount: res.summary?.openCount ?? 0,
          closedCount: res.summary?.closedCount ?? 0,
          unrealizedPnL: res.summary?.unrealizedPnL ?? 0,
          realizedPnL: res.summary?.realizedPnL ?? 0,
          totalPnL:
            res.summary?.totalPnL ??
            Number(
              ((res.summary?.unrealizedPnL ?? 0) + (res.summary?.realizedPnL ?? 0)).toFixed(2)
            ),
        },
      });
      if (res.wallet) {
        dispatch(setWalletState(res.wallet));
      }
    },
    [dispatch]
  );

  const refreshAll = useCallback(
    async (targetUnderlying = underlying, targetExpiry = selectedExpiry) => {
      try {
        const [chainRes, acctRes] = await Promise.all([
          optionsService.getOptionsChain({
            underlying: targetUnderlying,
            expiry: targetExpiry || undefined,
          }),
          optionsService.getOptionsAccount().catch(() => null),
        ]);
        setChain(chainRes.chain);
        if (!targetExpiry && chainRes.chain?.selectedExpiry) {
          setSelectedExpiry(chainRes.chain.selectedExpiry);
        }
        if (acctRes) {
          applyAccountResponse(acctRes);
        }
      } catch (err) {
        setErrorMsg(err.message || 'Unable to load synthetic options chain.');
      } finally {
        setLoadingChain(false);
      }
    },
    [underlying, selectedExpiry, applyAccountResponse]
  );

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const [underlyingsRes, chainRes, acctRes] = await Promise.all([
          optionsService.getUnderlyings().catch(() => null),
          optionsService.getOptionsChain({
            underlying,
            expiry: selectedExpiry || undefined,
          }),
          optionsService.getOptionsAccount().catch(() => null),
        ]);
        if (!active) return;
        if (underlyingsRes?.underlyings?.length) {
          setUnderlyings(underlyingsRes.underlyings);
        }
        setChain(chainRes.chain);
        if (!selectedExpiry && chainRes.chain?.selectedExpiry) {
          setSelectedExpiry(chainRes.chain.selectedExpiry);
        }
        if (acctRes) {
          applyAccountResponse(acctRes);
        }
      } catch (err) {
        if (active) setErrorMsg(err.message || 'Unable to load synthetic options chain.');
      } finally {
        if (active) setLoadingChain(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, [underlying, selectedExpiry, applyAccountResponse]);

  useEffect(() => {
    marketSocketService.subscribeOptions(underlying);

    const handleOptionsUpdate = (payload) => {
      if (payload?.chain?.underlying === underlying) {
        setChain((prev) => {
          if (prev?.selectedExpiry && payload.chain.selectedExpiry !== prev.selectedExpiry) {
            return prev;
          }
          return payload.chain;
        });
      }
    };

    const handlePrivatePositionUpdate = (payload) => {
      if (payload && (payload.positions || payload.openPositions || payload.wallet)) {
        applyAccountResponse(payload);
      }
    };

    const handlePrivateOrderUpdate = (payload) => {
      if (!payload?.order) return;
      setFeedback(`Order ${payload.order.status}: ${payload.order.contractSymbol}`);
      optionsService
        .getOptionsAccount()
        .then((acct) => applyAccountResponse(acct))
        .catch(() => {});
    };

    marketSocketService.onEvent('options:update', handleOptionsUpdate);
    marketSocketService.onEvent('options:position_updated', handlePrivatePositionUpdate);
    marketSocketService.onEvent('options:order_updated', handlePrivateOrderUpdate);

    return () => {
      marketSocketService.offEvent('options:update', handleOptionsUpdate);
      marketSocketService.offEvent('options:position_updated', handlePrivatePositionUpdate);
      marketSocketService.offEvent('options:order_updated', handlePrivateOrderUpdate);
      marketSocketService.unsubscribeOptions(underlying);
    };
  }, [underlying, applyAccountResponse]);

  const handleUnderlyingChange = (nextUnderlying) => {
    setUnderlying(nextUnderlying);
    setSelectedExpiry('');
    setTicket(null);
    setErrorMsg('');
    setFeedback(null);
  };

  const openBuyTicket = (strikePrice, optionType, quote) => {
    const lot = quote?.lotSize || chain?.lotSize || 75;
    setTicket({
      mode: 'ORDER',
      side: 'BUY',
      optionType,
      strikePrice,
      underlying: quote?.underlying || underlying,
      expiryDate: chain?.selectedExpiry || quote?.expiryDate,
      quote,
    });
    setOrderType('MARKET');
    setQuantity(lot);
    setLimitPrice(String(quote.ask ?? quote.ltp ?? ''));
    setTriggerPrice('');
    setErrorMsg('');
    setFeedback(null);
  };

  const openExitTicket = (position, initialOrderType = 'MARKET', defaultQuantity = null) => {
    const avail = Math.max(0, Number(position.availableQuantity ?? position.quantity ?? 0));
    if (avail <= 0) {
      setErrorMsg('No available quantity left to exit (remaining units are reserved in pending orders).');
      return;
    }
    const qty = defaultQuantity ? Math.min(avail, defaultQuantity) : avail;
    const bid = Number(position.executableExitPrice ?? position.latestBid ?? position.currentPrice ?? 0);
    setTicket({
      mode: 'EXIT',
      positionId: position.id,
      side: 'SELL',
      optionType: position.optionType,
      strikePrice: position.strikePrice,
      expiryDate: position.expiryDate,
      underlying: position.underlying,
      maxQuantity: avail,
      quote: {
        contractSymbol: position.contractSymbol,
        lotSize: position.lotSize,
        ltp: position.currentPrice,
        bid,
        ask: position.latestAsk ?? position.currentPrice,
      },
    });
    setOrderType(initialOrderType);
    setQuantity(qty);
    setLimitPrice(String(bid || position.currentPrice || ''));
    if (initialOrderType === 'STOP_LOSS' || initialOrderType === 'STOP_LIMIT') {
      const suggestedSl = Math.max(0.05, Number((bid * 0.9).toFixed(2)));
      setTriggerPrice(String(suggestedSl));
      setLimitPrice(String(Math.max(0.05, Number((suggestedSl * 0.98).toFixed(2)))));
    } else if (initialOrderType === 'TARGET') {
      const suggestedTgt = Number((bid * 1.15).toFixed(2));
      setTriggerPrice(String(suggestedTgt));
    } else {
      setTriggerPrice('');
    }
    setErrorMsg('');
    setFeedback(null);
  };

  const handleQuickFullExit = async (position) => {
    const avail = Math.max(0, Number(position.availableQuantity ?? position.quantity ?? 0));
    if (avail <= 0) {
      setErrorMsg('No unreserved quantity available for full exit.');
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    setFeedback(null);
    try {
      const res = await optionsService.exitOptionPosition(position.id, {
        quantity: avail,
        orderType: 'MARKET',
      });
      applyAccountResponse(res);
      setFeedback(`Closed ${avail} qty of ${position.contractSymbol} at Market Bid.`);
    } catch (err) {
      setErrorMsg(err.message || 'Could not execute full exit.');
    } finally {
      setSubmitting(false);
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
      ? Number(ticket.quote?.ask ?? ticket.quote?.ltp ?? 0)
      : Number(ticket.quote?.bid ?? ticket.quote?.ltp ?? 0);
  }, [ticket, orderType, limitPrice, triggerPrice]);

  const estimatedOrderValue = useMemo(() => {
    const q = Math.max(0, Number(quantity) || 0);
    return Number((q * estimatedReferencePrice).toFixed(2));
  }, [quantity, estimatedReferencePrice]);

  const estimatedCharges = useMemo(
    () => calculateVirtualCharges(estimatedOrderValue, 0),
    [estimatedOrderValue]
  );

  const handleSubmitOptionOrder = async (e) => {
    e.preventDefault();
    if (!ticket) return;

    const cleanQty = Math.floor(Number(quantity));
    if (!Number.isFinite(cleanQty) || cleanQty <= 0) {
      setErrorMsg('Quantity must be a positive whole number.');
      return;
    }
    if (ticket.side === 'SELL' && ticket.maxQuantity && cleanQty > ticket.maxQuantity) {
      setErrorMsg(`Exit quantity exceeds available quantity (${ticket.maxQuantity}).`);
      return;
    }
    if ((orderType === 'LIMIT' || orderType === 'STOP_LIMIT') && !(Number(limitPrice) > 0)) {
      setErrorMsg('Limit price must be positive.');
      return;
    }
    if (
      (orderType === 'STOP_LOSS' || orderType === 'STOP_LIMIT' || orderType === 'TARGET') &&
      !(Number(triggerPrice) > 0)
    ) {
      setErrorMsg('Trigger price must be positive.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    setFeedback(null);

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
          underlying: ticket.underlying || underlying,
          expiryDate: ticket.expiryDate || chain?.selectedExpiry,
          strikePrice: ticket.strikePrice,
          optionType: ticket.optionType,
          side: ticket.side,
          orderType,
          quantity: cleanQty,
          limitPrice:
            orderType === 'LIMIT' || orderType === 'STOP_LIMIT'
              ? Number(limitPrice)
              : undefined,
          triggerPrice:
            orderType === 'STOP_LOSS' || orderType === 'STOP_LIMIT' || orderType === 'TARGET'
              ? Number(triggerPrice)
              : undefined,
        });
      }
      applyAccountResponse(res);
      setFeedback(
        `${res.order?.status || 'SUBMITTED'}: ${res.order?.side || ticket.side} ${cleanQty} qty ${
          res.order?.contractSymbol || ticket.quote?.contractSymbol
        }`
      );
      setTicket(null);
    } catch (err) {
      setErrorMsg(err.message || 'Option order could not be placed.');
    } finally {
      setSubmitting(false);
    }
  };

  const openModifyRow = (ord) => {
    setEditingOrderId(ord.id);
    setEditQty(String(ord.remainingQuantity ?? ord.quantity ?? ''));
    setEditLimitPrice(ord.limitPrice != null ? String(ord.limitPrice) : '');
    setEditTriggerPrice(ord.triggerPrice != null ? String(ord.triggerPrice) : '');
    setErrorMsg('');
  };

  const handleSaveModifyOrder = async (ord) => {
    let updates;
    try {
      updates = buildModifyOptionOrderUpdates(ord, {
        desiredRemainingQuantity: editQty,
        limitPrice: editLimitPrice,
        triggerPrice: editTriggerPrice,
      });
    } catch (validationErr) {
      setErrorMsg(validationErr.message || 'Invalid order modification parameters.');
      return;
    }

    if (Object.keys(updates).length === 0) {
      setEditingOrderId(null);
      return;
    }

    setSavingModify(true);
    setErrorMsg('');
    try {
      const res = await optionsService.modifyOptionOrder(ord.id, updates);
      applyAccountResponse(res);
      setEditingOrderId(null);
      setFeedback(`Updated pending order for ${ord.contractSymbol}.`);
    } catch (err) {
      setErrorMsg(err.message || 'Unable to modify pending option order.');
    } finally {
      setSavingModify(false);
    }
  };

  const handleCancelOptionOrder = async (orderId) => {
    setErrorMsg('');
    try {
      const res = await optionsService.cancelOptionOrder(orderId);
      applyAccountResponse(res);
      setFeedback(`Cancelled option order (${res.order.contractSymbol}). Reservations released.`);
    } catch (err) {
      setErrorMsg(err.message || 'Unable to cancel option order.');
    }
  };

  const availableTicketOrderTypes =
    ticket?.side === 'BUY'
      ? ['MARKET', 'LIMIT']
      : ['MARKET', 'LIMIT', 'STOP_LOSS', 'STOP_LIMIT', 'TARGET'];

  const lotUnit = ticket?.quote?.lotSize || chain?.lotSize || 75;

  return (
    <div className="space-y-5">
      {/* Mandatory Synthetic Options Transparency Banner */}
      <div className="rounded-xl border border-amber-300/70 dark:border-amber-500/30 bg-amber-50/90 dark:bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
          <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold tracking-wide uppercase">
              SYNTHETIC OPTIONS DATA — EDUCATIONAL SIMULATION ONLY
            </p>
            <p className="text-[11px] opacity-90 mt-0.5">
              All option premiums, bid/ask spreads, open interest, IV, and Black-Scholes Greeks are
              mathematically generated for virtual learning. Buy executes at Ask, exits execute at
              Bid. No naked short option selling.
            </p>
          </div>
        </div>
        <div className="text-right text-xs font-mono-num">
          <div className="text-slate-600 dark:text-slate-300">
            Wallet Cash: <span className="font-bold text-[#00B386]">{formatINR(availableBalance)}</span>
          </div>
          {reservedBalance > 0 && (
            <div className="text-[11px] text-amber-700 dark:text-amber-300">
              Reserved: {formatINR(reservedBalance)}
            </div>
          )}
        </div>
      </div>

      {/* Controls Header */}
      <Card className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
            {underlyings.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleUnderlyingChange(item.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  underlying === item.id
                    ? 'bg-white dark:bg-slate-900 text-[#00B386] shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                {item.displayName || item.id}
              </button>
            ))}
          </div>

          {chain && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                {chain.exchange || (underlying === 'SENSEX' ? 'BSE' : 'NSE')}
              </span>
              <span className="text-slate-500">Spot:</span>
              <span className="font-mono-num font-bold text-slate-900 dark:text-white text-sm">
                {formatNumber(chain.spotPrice, 2)}
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                ATM {chain.atmStrike} • Lot {chain.lotSize}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {chain?.expiries?.length > 0 && (
            <label className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
              <span>Expiry:</span>
              <select
                value={selectedExpiry || chain.selectedExpiry}
                onChange={(e) => setSelectedExpiry(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
              >
                {chain.expiries.map((exp) => (
                  <option key={exp} value={exp}>
                    {exp}
                  </option>
                ))}
              </select>
            </label>
          )}

          <button
            type="button"
            onClick={() => refreshAll()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </Card>

      {feedback && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {errorMsg && (
        <div className="px-4 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Sub-view Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800">
        {[
          { id: 'CHAIN', label: 'Synthetic Options Chain' },
          { id: 'POSITIONS', label: `Open Positions (${openPositions.length})` },
          { id: 'PENDING', label: `Pending Orders (${pendingOrders.length})` },
          { id: 'HISTORY', label: `Order History (${orderHistory.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === t.id
                ? 'border-[#00B386] text-[#00B386]'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className={ticket ? 'lg:col-span-8' : 'lg:col-span-12'}>
          {activeTab === 'CHAIN' && (
            <Card className="overflow-hidden">
              {loadingChain && !chain ? (
                <div className="p-10 text-center text-xs text-slate-500">
                  Calculating Black-Scholes options chain...
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-[11px] font-mono-num border-collapse">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                        <th colSpan={7} className="py-2 px-2 text-center text-emerald-600 font-bold">
                          CALLS (CE) — Delta / OI / IV / Bid-Ask / LTP
                        </th>
                        <th className="py-2 px-3 text-center bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-bold">
                          STRIKE
                        </th>
                        <th colSpan={7} className="py-2 px-2 text-center text-rose-600 font-bold">
                          PUTS (PE) — LTP / Bid-Ask / IV / OI / Delta
                        </th>
                      </tr>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 bg-slate-50/50 dark:bg-slate-900/30">
                        <th className="py-2 px-2 text-right">Delta</th>
                        <th className="py-2 px-2 text-right hidden md:table-cell">Theta</th>
                        <th className="py-2 px-2 text-right hidden lg:table-cell">Vega</th>
                        <th className="py-2 px-2 text-right hidden xl:table-cell">OI</th>
                        <th className="py-2 px-2 text-right">IV%</th>
                        <th className="py-2 px-2 text-right hidden sm:table-cell">Bid / Ask</th>
                        <th className="py-2 px-2 text-right">CE LTP</th>
                        <th className="py-2 px-3 text-center bg-slate-100 dark:bg-slate-800">₹</th>
                        <th className="py-2 px-2 text-left">PE LTP</th>
                        <th className="py-2 px-2 text-left hidden sm:table-cell">Bid / Ask</th>
                        <th className="py-2 px-2 text-left">IV%</th>
                        <th className="py-2 px-2 text-left hidden xl:table-cell">OI</th>
                        <th className="py-2 px-2 text-left hidden lg:table-cell">Vega</th>
                        <th className="py-2 px-2 text-left hidden md:table-cell">Theta</th>
                        <th className="py-2 px-2 text-left">Delta</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {(chain?.rows || []).map((row) => (
                        <tr
                          key={row.strikePrice}
                          className={
                            row.isATM
                              ? 'bg-emerald-50/60 dark:bg-emerald-500/10'
                              : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/30'
                          }
                        >
                          {/* CE */}
                          <td className="py-2 px-2 text-right text-slate-600 dark:text-slate-300">
                            {row.ce.delta.toFixed(2)}
                          </td>
                          <td className="py-2 px-2 text-right text-rose-500 hidden md:table-cell">
                            {row.ce.theta.toFixed(2)}
                          </td>
                          <td className="py-2 px-2 text-right text-slate-500 hidden lg:table-cell">
                            {row.ce.vega.toFixed(2)}
                          </td>
                          <td className="py-2 px-2 text-right text-slate-500 hidden xl:table-cell">
                            {formatVolume(row.ce.openInterest || 0)}
                          </td>
                          <td className="py-2 px-2 text-right text-slate-500">{row.ce.iv}%</td>
                          <td className="py-2 px-2 text-right text-[10px] text-slate-400 hidden sm:table-cell">
                            {row.ce.bid}/{row.ce.ask}
                          </td>
                          <td className="py-2 px-2 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <span
                                className={`font-bold ${
                                  row.ce.isITM
                                    ? 'text-emerald-700 dark:text-emerald-300'
                                    : 'text-slate-900 dark:text-white'
                                }`}
                              >
                                ₹{row.ce.ltp.toFixed(2)}
                              </span>
                              <button
                                type="button"
                                onClick={() => openBuyTicket(row.strikePrice, 'CE', row.ce)}
                                className="px-1.5 py-0.5 rounded bg-[#00B386] text-white text-[10px] font-sans font-bold hover:bg-[#009973]"
                              >
                                Buy CE
                              </button>
                            </div>
                          </td>

                          {/* STRIKE */}
                          <td className="py-2 px-3 text-center font-bold bg-slate-100/80 dark:bg-slate-800/80 text-slate-900 dark:text-white">
                            <div className="flex flex-col items-center">
                              <span>{row.strikePrice}</span>
                              <span className="text-[9px] font-sans font-semibold text-slate-500">
                                {row.isATM ? 'ATM' : `${row.ce.moneyness}/${row.pe.moneyness}`}
                              </span>
                            </div>
                          </td>

                          {/* PE */}
                          <td className="py-2 px-2 text-left">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openBuyTicket(row.strikePrice, 'PE', row.pe)}
                                className="px-1.5 py-0.5 rounded bg-rose-500 text-white text-[10px] font-sans font-bold hover:bg-rose-600"
                              >
                                Buy PE
                              </button>
                              <span
                                className={`font-bold ${
                                  row.pe.isITM
                                    ? 'text-emerald-700 dark:text-emerald-300'
                                    : 'text-slate-900 dark:text-white'
                                }`}
                              >
                                ₹{row.pe.ltp.toFixed(2)}
                              </span>
                            </div>
                          </td>
                          <td className="py-2 px-2 text-left text-[10px] text-slate-400 hidden sm:table-cell">
                            {row.pe.bid}/{row.pe.ask}
                          </td>
                          <td className="py-2 px-2 text-left text-slate-500">{row.pe.iv}%</td>
                          <td className="py-2 px-2 text-left text-slate-500 hidden xl:table-cell">
                            {formatVolume(row.pe.openInterest || 0)}
                          </td>
                          <td className="py-2 px-2 text-left text-slate-500 hidden lg:table-cell">
                            {row.pe.vega.toFixed(2)}
                          </td>
                          <td className="py-2 px-2 text-left text-rose-500 hidden md:table-cell">
                            {row.pe.theta.toFixed(2)}
                          </td>
                          <td className="py-2 px-2 text-left text-slate-600 dark:text-slate-300">
                            {row.pe.delta.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {activeTab === 'POSITIONS' && (
            <Card className="p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <h2 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                  Long Synthetic Option Positions
                </h2>
                <div className="flex flex-wrap items-center gap-4 font-mono-num">
                  <span>
                    Unrealized P&amp;L:{' '}
                    <strong
                      className={
                        accountState.summary.unrealizedPnL >= 0
                          ? 'text-[#00B386]'
                          : 'text-rose-500'
                      }
                    >
                      {formatINR(accountState.summary.unrealizedPnL)}
                    </strong>
                  </span>
                  <span>
                    Realized P&amp;L:{' '}
                    <strong
                      className={
                        accountState.summary.realizedPnL >= 0 ? 'text-[#00B386]' : 'text-rose-500'
                      }
                    >
                      {formatINR(accountState.summary.realizedPnL)}
                    </strong>
                  </span>
                  <span>
                    Total P&amp;L:{' '}
                    <strong
                      className={
                        (accountState.summary.totalPnL ?? 0) >= 0
                          ? 'text-[#00B386]'
                          : 'text-rose-500'
                      }
                    >
                      {formatINR(accountState.summary.totalPnL ?? 0)}
                    </strong>
                  </span>
                </div>
              </div>

              {accountState.positions?.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  No option positions yet. Select any CE or PE strike from the Synthetic Options
                  Chain to place a virtual BUY order.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 text-left">
                        <th className="py-2">Contract</th>
                        <th className="py-2 text-right">Qty / Reserved</th>
                        <th className="py-2 text-right">Buy Avg</th>
                        <th className="py-2 text-right">Exit Bid</th>
                        <th className="py-2 text-right">Unrealized</th>
                        <th className="py-2 text-right">Realized</th>
                        <th className="py-2 text-right">Total P&amp;L</th>
                        <th className="py-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {accountState.positions.map((pos) => {
                        const exitBid =
                          pos.executableExitPrice ?? pos.latestBid ?? pos.currentPrice;
                        const totalPnL =
                          pos.totalPnL ??
                          Number(((pos.unrealizedPnL || 0) + (pos.realizedPnL || 0)).toFixed(2));
                        const hasAvailable = pos.status === 'OPEN' && (pos.availableQuantity ?? pos.quantity) > 0;
                        return (
                          <tr key={pos.id}>
                            <td className="py-2.5 font-semibold">
                              <div>{pos.contractSymbol}</div>
                              <div className="text-[10px] text-slate-400">
                                {pos.underlying} • {pos.exchange || 'NSE'}
                              </div>
                            </td>
                            <td className="py-2.5 text-right font-mono-num">
                              <div>{pos.quantity} qty</div>
                              {pos.reservedQuantity > 0 && (
                                <div className="text-[10px] text-amber-600 dark:text-amber-400">
                                  Res: {pos.reservedQuantity}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 text-right font-mono-num">
                              {formatINR(pos.avgPrice)}
                            </td>
                            <td className="py-2.5 text-right font-mono-num">
                              {formatINR(exitBid)}
                            </td>
                            <td
                              className={`py-2.5 text-right font-mono-num font-semibold ${
                                pos.unrealizedPnL >= 0 ? 'text-[#00B386]' : 'text-rose-500'
                              }`}
                            >
                              {formatINR(pos.unrealizedPnL)}
                            </td>
                            <td
                              className={`py-2.5 text-right font-mono-num font-semibold ${
                                pos.realizedPnL >= 0 ? 'text-[#00B386]' : 'text-rose-500'
                              }`}
                            >
                              {formatINR(pos.realizedPnL)}
                            </td>
                            <td
                              className={`py-2.5 text-right font-mono-num font-bold ${
                                totalPnL >= 0 ? 'text-[#00B386]' : 'text-rose-500'
                              }`}
                            >
                              {formatINR(totalPnL)}
                            </td>
                            <td className="py-2.5 text-right">
                              {hasAvailable ? (
                                <div className="inline-flex flex-wrap justify-end gap-1">
                                  <button
                                    type="button"
                                    disabled={submitting}
                                    onClick={() => handleQuickFullExit(pos)}
                                    className="px-2 py-1 rounded bg-rose-500 text-white text-[10px] font-bold hover:bg-rose-600 disabled:opacity-50"
                                  >
                                    Full Exit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openExitTicket(
                                        pos,
                                        'MARKET',
                                        Math.max(
                                          1,
                                          Math.floor((pos.availableQuantity ?? pos.quantity) / 2)
                                        )
                                      )
                                    }
                                    className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-[10px] font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                                  >
                                    Partial
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openExitTicket(pos, 'STOP_LOSS')}
                                    className="px-2 py-1 rounded border border-amber-300 text-amber-700 dark:text-amber-300 text-[10px] font-semibold hover:bg-amber-50 dark:hover:bg-amber-500/10"
                                  >
                                    SL
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openExitTicket(pos, 'TARGET')}
                                    className="px-2 py-1 rounded border border-emerald-300 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-500/10"
                                  >
                                    Target
                                  </button>
                                </div>
                              ) : (
                                <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold">
                                  {pos.status}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {activeTab === 'PENDING' && (
            <Card className="p-4">
              {pendingOrders.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  No pending LIMIT, STOP_LOSS, STOP_LIMIT or TARGET option orders.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 text-left">
                        <th className="py-2">Contract</th>
                        <th className="py-2">Side / Type</th>
                        <th className="py-2 text-right">Qty / Rem</th>
                        <th className="py-2 text-right">Limit / Trigger</th>
                        <th className="py-2">Status</th>
                        <th className="py-2">Created</th>
                        <th className="py-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {pendingOrders.map((ord) => {
                        const isEditing = editingOrderId === ord.id;
                        const canAct = MODIFIABLE_STATUSES.has(ord.status);
                        return (
                          <tr key={ord.id}>
                            <td className="py-2 font-semibold">{ord.contractSymbol}</td>
                            <td className="py-2">
                              <span
                                className={`font-bold mr-1 ${
                                  ord.side === 'BUY' ? 'text-[#00B386]' : 'text-rose-500'
                                }`}
                              >
                                {ord.side}
                              </span>
                              <span className="text-slate-500">{ord.orderType}</span>
                            </td>
                            <td className="py-2 text-right font-mono-num">
                              {isEditing ? (
                                <div className="inline-flex flex-col items-end gap-0.5">
                                  <input
                                    type="number"
                                    min={1}
                                    title="Edit remaining quantity"
                                    value={editQty}
                                    onChange={(e) => setEditQty(e.target.value)}
                                    className="w-16 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-right"
                                  />
                                  {(ord.filledQuantity || 0) > 0 && (
                                    <span className="text-[10px] text-slate-400">
                                      +{ord.filledQuantity} filled
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <>
                                  <span>
                                    Rem {ord.remainingQuantity ?? ord.quantity}/{ord.quantity}
                                  </span>
                                  {(ord.filledQuantity || 0) > 0 && (
                                    <div className="text-[10px] text-[#00B386]">
                                      Filled: {ord.filledQuantity}
                                    </div>
                                  )}
                                </>
                              )}
                            </td>
                            <td className="py-2 text-right font-mono-num">
                              {isEditing ? (
                                <div className="inline-flex gap-1">
                                  {(ord.orderType === 'LIMIT' ||
                                    ord.orderType === 'STOP_LIMIT') && (
                                    <input
                                      type="number"
                                      step="0.05"
                                      min="0.05"
                                      placeholder="Limit"
                                      value={editLimitPrice}
                                      onChange={(e) => setEditLimitPrice(e.target.value)}
                                      className="w-20 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-right"
                                    />
                                  )}
                                  {(ord.orderType === 'STOP_LOSS' ||
                                    ord.orderType === 'STOP_LIMIT' ||
                                    ord.orderType === 'TARGET') && (
                                    <input
                                      type="number"
                                      step="0.05"
                                      min="0.05"
                                      placeholder="Trigger"
                                      value={editTriggerPrice}
                                      onChange={(e) => setEditTriggerPrice(e.target.value)}
                                      className="w-20 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-right"
                                    />
                                  )}
                                </div>
                              ) : (
                                <>
                                  {ord.limitPrice != null ? `L:${formatINR(ord.limitPrice)}` : ''}
                                  {ord.limitPrice != null && ord.triggerPrice != null ? ' • ' : ''}
                                  {ord.triggerPrice != null
                                    ? `T:${formatINR(ord.triggerPrice)}`
                                    : ''}
                                </>
                              )}
                            </td>
                            <td className="py-2">
                              <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                                {ord.status}
                              </span>
                            </td>
                            <td className="py-2 text-[10px] text-slate-400">
                              {formatTimestamp(ord.createdAt)}
                            </td>
                            <td className="py-2 text-right">
                              {isEditing ? (
                                <div className="inline-flex gap-1">
                                  <button
                                    type="button"
                                    disabled={savingModify}
                                    onClick={() => handleSaveModifyOrder(ord)}
                                    className="px-2 py-1 rounded bg-[#00B386] text-white text-[10px] font-bold"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingOrderId(null)}
                                    className="px-2 py-1 rounded border border-slate-300 text-[10px]"
                                  >
                                    Back
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex gap-1">
                                  <button
                                    type="button"
                                    disabled={!canAct}
                                    onClick={() => openModifyRow(ord)}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-[10px] font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                    Modify
                                  </button>
                                  <button
                                    type="button"
                                    disabled={!canAct}
                                    onClick={() => handleCancelOptionOrder(ord.id)}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-rose-300 text-rose-600 text-[10px] font-semibold hover:bg-rose-50 disabled:opacity-40"
                                  >
                                    <XCircle className="w-3 h-3" />
                                    Cancel
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {activeTab === 'HISTORY' && (
            <Card className="p-4">
              {orderHistory.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  No completed, rejected, cancelled, or expired option orders yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 text-left">
                        <th className="py-2">Contract</th>
                        <th className="py-2">Side / Type</th>
                        <th className="py-2 text-right">Qty</th>
                        <th className="py-2 text-right">Exec Price</th>
                        <th className="py-2 text-right">Charges</th>
                        <th className="py-2 text-right">Realized P&amp;L</th>
                        <th className="py-2">Status / Note</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {orderHistory.map((ord) => (
                        <tr key={ord.id}>
                          <td className="py-2 font-semibold">{ord.contractSymbol}</td>
                          <td className="py-2">
                            <span
                              className={`font-bold mr-1 ${
                                ord.side === 'BUY' ? 'text-[#00B386]' : 'text-rose-500'
                              }`}
                            >
                              {ord.side}
                            </span>
                            <span className="text-slate-500">{ord.orderType}</span>
                          </td>
                          <td className="py-2 text-right font-mono-num">
                            {ord.filledQuantity || ord.quantity}
                          </td>
                          <td className="py-2 text-right font-mono-num">
                            {formatINR(ord.executionPrice || ord.limitPrice || ord.triggerPrice || 0)}
                          </td>
                          <td className="py-2 text-right font-mono-num">
                            {formatINR(ord.charges || 0)}
                          </td>
                          <td
                            className={`py-2 text-right font-mono-num font-semibold ${
                              (ord.realizedPnL || 0) >= 0 ? 'text-[#00B386]' : 'text-rose-500'
                            }`}
                          >
                            {ord.side === 'SELL' ? formatINR(ord.realizedPnL || 0) : '—'}
                          </td>
                          <td className="py-2">
                            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold">
                              {ord.status}
                            </span>
                            {ord.rejectionReason && (
                              <div className="text-[10px] text-rose-500 mt-0.5">
                                {ord.rejectionReason}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}
        </div>

        {/* Virtual Option Order Ticket */}
        {ticket && (
          <Card className="lg:col-span-4 p-4 sm:p-5 space-y-4 border-2 border-[#00B386]/35">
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
                  {ticket.quote?.contractSymbol}
                </h3>
                <p className="text-[11px] text-slate-500 font-mono-num mt-0.5">
                  Bid ₹{Number(ticket.quote?.bid ?? 0).toFixed(2)} • Ask ₹
                  {Number(ticket.quote?.ask ?? 0).toFixed(2)} • LTP ₹
                  {Number(ticket.quote?.ltp ?? 0).toFixed(2)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTicket(null)}
                className="text-xs text-slate-400 hover:text-slate-700"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleSubmitOptionOrder} className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {availableTicketOrderTypes.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setOrderType(t)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border ${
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
                  {ticket.maxQuantity && (
                    <span className="text-[11px] text-slate-400">
                      Avail: {ticket.maxQuantity}
                    </span>
                  )}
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
                    className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold"
                  >
                    1 Lot ({lotUnit})
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuantity(lotUnit * 2)}
                    className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold"
                  >
                    2 Lots ({lotUnit * 2})
                  </button>
                  {ticket.maxQuantity && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setQuantity(Math.max(1, Math.floor(ticket.maxQuantity / 2)))
                        }
                        className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold"
                      >
                        Half ({Math.max(1, Math.floor(ticket.maxQuantity / 2))})
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuantity(ticket.maxQuantity)}
                        className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold"
                      >
                        Max ({ticket.maxQuantity})
                      </button>
                    </>
                  )}
                </div>
              </div>

              {(orderType === 'STOP_LOSS' ||
                orderType === 'STOP_LIMIT' ||
                orderType === 'TARGET') && (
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
                  <strong>{ticket.side === 'BUY' ? 'Ask Price' : 'Bid Price'}</strong>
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
                className={`w-full py-2.5 rounded-xl text-xs font-bold text-white flex items-center justify-center gap-2 ${
                  ticket.side === 'BUY'
                    ? 'bg-[#00B386] hover:bg-[#009973]'
                    : 'bg-rose-500 hover:bg-rose-600'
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
        )}
      </div>
    </div>
  );
}
