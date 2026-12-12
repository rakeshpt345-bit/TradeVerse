import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import OptionChainTable from '../components/options/OptionChainTable';
import OptionOrderTicket from '../components/options/OptionOrderTicket';
import Card from '../components/ui/Card';
import { setWalletState } from '../redux/features/walletSlice';
import { buildModifyOptionOrderUpdates, optionsService } from '../services/optionsService';
import { marketSocketService } from '../services/socketService';
import { formatINR, formatNumber, formatTimestamp } from '../utils/formatters';

const DEFAULT_UNDERLYINGS = [
  { id: 'NIFTY50', underlying: 'NIFTY50', displayName: 'NIFTY 50', exchange: 'NSE', lotSize: 75, strikeStep: 50 },
  { id: 'BANKNIFTY', underlying: 'BANKNIFTY', displayName: 'BANKNIFTY', exchange: 'NSE', lotSize: 30, strikeStep: 100 },
  { id: 'SENSEX', underlying: 'SENSEX', displayName: 'SENSEX', exchange: 'BSE', lotSize: 10, strikeStep: 100 },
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

function ticketKeyFromState(ticket) {
  if (!ticket) return 'none';
  return `${ticket.mode}:${ticket.underlying}:${ticket.expiryDate}:${ticket.strikePrice}:${ticket.optionType}:${ticket.initialOrderType || 'MARKET'}:${ticket.positionId || ''}`;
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

  const [ticket, setTicket] = useState(null);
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

  const selectedSym = ticket?.quote?.contractSymbol;
  const chainRows = chain?.rows;
  const liveSelectedQuote = useMemo(() => {
    if (!selectedSym || !chainRows?.length) return null;
    for (const row of chainRows) {
      if (row.ce?.contractSymbol === selectedSym) return row.ce;
      if (row.pe?.contractSymbol === selectedSym) return row.pe;
    }
    return null;
  }, [selectedSym, chainRows]);

  const handleUnderlyingChange = (nextUnderlying) => {
    setUnderlying(nextUnderlying);
    setSelectedExpiry('');
    setTicket(null);
    setErrorMsg('');
    setFeedback(null);
  };

  const openBuyTicket = (strikePrice, optionType, quote) => {
    setTicket({
      mode: 'ORDER',
      side: 'BUY',
      optionType,
      strikePrice,
      underlying: quote?.underlying || underlying,
      expiryDate: chain?.selectedExpiry || quote?.expiryDate,
      quote,
    });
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
      initialOrderType,
      initialQuantity: qty,
      quote: {
        contractSymbol: position.contractSymbol,
        lotSize: position.lotSize,
        ltp: position.currentPrice,
        bid,
        ask: position.latestAsk ?? position.currentPrice,
      },
    });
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
            {underlyings.map((item) => {
              const code = item.underlying || item.id;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => handleUnderlyingChange(code)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    underlying === code
                      ? 'bg-white dark:bg-slate-900 text-[#00B386] shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                  }`}
                >
                  {item.displayName || code}
                </button>
              );
            })}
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
              <OptionChainTable
                chain={chain}
                loading={loadingChain}
                selectedContractSymbol={ticket?.quote?.contractSymbol}
                showExtendedGreeks
                onSelectContract={openBuyTicket}
              />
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

        {/* Shared Canonical Virtual Option Order Ticket */}
        {ticket && (
          <div className="lg:col-span-4">
            <OptionOrderTicket
              key={ticketKeyFromState(ticket)}
              ticket={ticket}
              chainLotSize={chain?.lotSize}
              liveQuote={liveSelectedQuote}
              onClose={() => setTicket(null)}
              onError={(msg) => setErrorMsg(msg)}
              onSuccess={(res, { cleanQty, side }) => {
                applyAccountResponse(res);
                setFeedback(
                  `${res.order?.status || 'SUBMITTED'}: ${res.order?.side || side} ${cleanQty} qty ${
                    res.order?.contractSymbol || ticket.quote?.contractSymbol
                  }`
                );
                setTicket(null);
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
