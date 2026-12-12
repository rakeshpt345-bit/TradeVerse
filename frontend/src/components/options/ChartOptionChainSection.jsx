import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Layers,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Link } from 'react-router-dom';
import { setWalletState } from '../../redux/features/walletSlice';
import { optionsService } from '../../services/optionsService';
import { marketSocketService } from '../../services/socketService';
import { formatINR, formatNumber } from '../../utils/formatters';
import Card from '../ui/Card';
import OptionChainTable from './OptionChainTable';
import OptionOrderTicket from './OptionOrderTicket';

function ticketKeyFromState(ticket) {
  if (!ticket) return 'none';
  return `${ticket.mode}:${ticket.underlying}:${ticket.expiryDate}:${ticket.strikePrice}:${ticket.optionType}:${ticket.initialOrderType || 'MARKET'}:${ticket.positionId || ''}`;
}

export default function ChartOptionChainSection({
  underlying,
  displayName,
  exchange,
  spotPrice = null,
}) {
  const dispatch = useDispatch();

  const [isExpanded, setIsExpanded] = useState(true);
  const [selectedExpiry, setSelectedExpiry] = useState('');
  const [chain, setChain] = useState(null);
  const [loadingChain, setLoadingChain] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [feedback, setFeedback] = useState('');

  const [accountState, setAccountState] = useState({
    openPositions: [],
    pendingOrders: [],
  });
  const [showAccountStrip, setShowAccountStrip] = useState(false);

  const [ticket, setTicket] = useState(null);

  const applyAccountSync = useCallback(
    (res) => {
      if (!res) return;
      const openPositions =
        res.openPositions || (res.positions || []).filter((p) => p.status === 'OPEN');
      const pendingOrders =
        res.pendingOrders ||
        (res.orders || []).filter((o) =>
          ['PENDING', 'TRIGGERED', 'PARTIALLY_FILLED'].includes(o.status)
        );
      setAccountState({ openPositions, pendingOrders });
      if (res.wallet) {
        dispatch(setWalletState(res.wallet));
      }
    },
    [dispatch]
  );

  const refreshChain = useCallback(
    async (expiryOverride = selectedExpiry) => {
      if (!underlying) return;
      setLoadingChain(true);
      setErrorMsg('');
      try {
        const [chainRes, acctRes] = await Promise.all([
          optionsService.getOptionsChain({
            underlying,
            expiry: expiryOverride || undefined,
          }),
          optionsService.getOptionsAccount().catch(() => null),
        ]);
        setChain(chainRes.chain);
        if (!expiryOverride && chainRes.chain?.selectedExpiry) {
          setSelectedExpiry(chainRes.chain.selectedExpiry);
        }
        if (acctRes) applyAccountSync(acctRes);
      } catch (err) {
        setErrorMsg(err.message || `Unable to load synthetic option chain for ${underlying}.`);
      } finally {
        setLoadingChain(false);
      }
    },
    [underlying, selectedExpiry, applyAccountSync]
  );

  useEffect(() => {
    let active = true;
    async function initChain() {
      if (!underlying) return;
      setLoadingChain(true);
      setErrorMsg('');
      try {
        const [chainRes, acctRes] = await Promise.all([
          optionsService.getOptionsChain({
            underlying,
            expiry: selectedExpiry || undefined,
          }),
          optionsService.getOptionsAccount().catch(() => null),
        ]);
        if (!active) return;
        setChain(chainRes.chain);
        if (!selectedExpiry && chainRes.chain?.selectedExpiry) {
          setSelectedExpiry(chainRes.chain.selectedExpiry);
        }
        if (acctRes) {
          applyAccountSync(acctRes);
        }
      } catch (err) {
        if (active) {
          setErrorMsg(err.message || `Unable to load option chain for ${underlying}.`);
        }
      } finally {
        if (active) {
          setLoadingChain(false);
        }
      }
    }
    initChain();
    return () => {
      active = false;
    };
  }, [underlying, selectedExpiry, applyAccountSync]);

  useEffect(() => {
    if (!underlying) return undefined;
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

    const handlePositionUpdate = (payload) => {
      if (payload) applyAccountSync(payload);
    };

    const handleOrderUpdate = () => {
      optionsService
        .getOptionsAccount()
        .then((acct) => applyAccountSync(acct))
        .catch(() => {});
    };

    marketSocketService.onEvent('options:update', handleOptionsUpdate);
    marketSocketService.onEvent('options:position_updated', handlePositionUpdate);
    marketSocketService.onEvent('options:order_updated', handleOrderUpdate);

    return () => {
      marketSocketService.offEvent('options:update', handleOptionsUpdate);
      marketSocketService.offEvent('options:position_updated', handlePositionUpdate);
      marketSocketService.offEvent('options:order_updated', handleOrderUpdate);
      marketSocketService.unsubscribeOptions(underlying);
    };
  }, [underlying, applyAccountSync]);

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

  const underlyingOpenPositions = useMemo(
    () => (accountState.openPositions || []).filter((p) => p.underlying === underlying),
    [accountState.openPositions, underlying]
  );

  const underlyingPendingOrders = useMemo(
    () => (accountState.pendingOrders || []).filter((o) => o.underlying === underlying),
    [accountState.pendingOrders, underlying]
  );

  const handleSelectContract = (strikePrice, optionType, quote) => {
    setErrorMsg('');
    setFeedback('');
    setTicket({
      mode: 'ORDER',
      side: 'BUY',
      optionType,
      strikePrice,
      underlying: quote?.underlying || underlying,
      expiryDate: chain?.selectedExpiry || quote?.expiryDate || selectedExpiry,
      quote,
    });
  };

  const handleOpenExitTicket = (position, exitOrderType = 'MARKET') => {
    const avail = Math.max(0, Number(position.availableQuantity ?? position.quantity ?? 0));
    if (avail <= 0) {
      setErrorMsg('No available quantity left to exit for this contract.');
      return;
    }
    setTicket({
      mode: 'EXIT',
      positionId: position.id,
      side: 'SELL',
      optionType: position.optionType,
      strikePrice: position.strikePrice,
      expiryDate: position.expiryDate,
      underlying: position.underlying,
      maxQuantity: avail,
      initialOrderType: exitOrderType,
      initialQuantity: avail,
      quote: {
        contractSymbol: position.contractSymbol,
        lotSize: position.lotSize,
        ltp: position.currentPrice,
        bid: position.executableExitPrice ?? position.latestBid ?? position.currentPrice,
        ask: position.latestAsk ?? position.currentPrice,
      },
    });
  };

  const handleCancelOrder = async (orderId) => {
    setErrorMsg('');
    try {
      const res = await optionsService.cancelOptionOrder(orderId);
      applyAccountSync(res);
      setFeedback(`Cancelled option order (${res.order?.contractSymbol || orderId}).`);
    } catch (err) {
      setErrorMsg(err.message || 'Unable to cancel option order.');
    }
  };

  const effectiveSpot = spotPrice ?? chain?.spotPrice;

  return (
    <Card className="overflow-hidden">
      {/* Option Chain Header */}
      <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60 dark:bg-slate-900/40">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#00B386]" />
            <h2 className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white">
              Option Chain
            </h2>
          </div>

          <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
            {displayName || underlying} ({exchange || chain?.exchange || 'NSE'})
          </span>

          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-amber-100/90 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-300/60 dark:border-amber-500/30">
            <ShieldAlert className="w-3 h-3" />
            SIMULATED DATA
          </span>

          {chain && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300 font-mono-num">
              {effectiveSpot ? (
                <span>Spot: {formatNumber(effectiveSpot, 2)}</span>
              ) : null}
              <span className="px-2 py-0.5 rounded bg-[#E6FAF4] dark:bg-emerald-500/15 text-[#008f6b] dark:text-emerald-300 font-semibold">
                ATM {chain.atmStrike} • Lot {chain.lotSize}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {chain?.expiries?.length > 0 && (
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
              <span>Expiry:</span>
              <select
                aria-label="Option expiry selector"
                value={selectedExpiry || chain.selectedExpiry}
                onChange={(e) => {
                  setSelectedExpiry(e.target.value);
                  setLoadingChain(true);
                  setErrorMsg('');
                }}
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
            onClick={() => setShowAccountStrip((v) => !v)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
          >
            Positions ({underlyingOpenPositions.length}) • Orders ({underlyingPendingOrders.length})
          </button>

          <button
            type="button"
            onClick={() => refreshChain()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <Link
            to="/options"
            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#00B386] hover:bg-[#E6FAF4] dark:hover:bg-emerald-500/10"
          >
            Full Options Desk
          </Link>

          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            aria-expanded={isExpanded}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#00B386] cursor-pointer"
          >
            <span>{isExpanded ? 'Collapse' : 'Expand'}</span>
            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Expandable Content */}
      {isExpanded && (
        <div className="p-4 sm:p-5 space-y-4">
          {feedback && (
            <div className="px-3.5 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{feedback}</span>
            </div>
          )}

          {errorMsg && (
            <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => refreshChain()}
                className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold hover:bg-rose-700 cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {/* Optional Inline Active Positions & Pending Orders Strip */}
          {showAccountStrip && (
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 space-y-3 text-xs">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div>
                  <h3 className="font-bold text-slate-800 dark:text-slate-100 mb-2">
                    Open {underlying} Positions ({underlyingOpenPositions.length})
                  </h3>
                  {underlyingOpenPositions.length === 0 ? (
                    <p className="text-[11px] text-slate-500">No open option positions for {underlying}.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {underlyingOpenPositions.map((pos) => (
                        <div
                          key={pos.id}
                          className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2"
                        >
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {pos.contractSymbol}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono-num">
                              Qty {pos.quantity} • Avg {formatINR(pos.avgPrice)} • Unr{' '}
                              <span className={pos.unrealizedPnL >= 0 ? 'text-[#00B386]' : 'text-rose-500'}>
                                {formatINR(pos.unrealizedPnL)}
                              </span>
                            </div>
                          </div>
                          {(pos.availableQuantity ?? pos.quantity) > 0 && (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleOpenExitTicket(pos, 'MARKET')}
                                className="px-2 py-1 rounded bg-rose-500 text-white text-[10px] font-bold hover:bg-rose-600 cursor-pointer"
                              >
                                Exit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenExitTicket(pos, 'STOP_LOSS')}
                                className="px-2 py-1 rounded border border-amber-300 text-amber-700 dark:text-amber-300 text-[10px] font-semibold cursor-pointer"
                              >
                                SL
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="font-bold text-slate-800 dark:text-slate-100 mb-2">
                    Pending {underlying} Orders ({underlyingPendingOrders.length})
                  </h3>
                  {underlyingPendingOrders.length === 0 ? (
                    <p className="text-[11px] text-slate-500">No pending option orders for {underlying}.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {underlyingPendingOrders.map((ord) => (
                        <div
                          key={ord.id}
                          className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2"
                        >
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {ord.side} {ord.orderType} • {ord.contractSymbol}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono-num">
                              Rem {ord.remainingQuantity ?? ord.quantity}/{ord.quantity} • {ord.status}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCancelOrder(ord.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-rose-300 text-rose-600 text-[10px] font-semibold hover:bg-rose-50 cursor-pointer"
                          >
                            <XCircle className="w-3 h-3" />
                            Cancel
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Chain + Inline Ticket Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className={ticket ? 'lg:col-span-8 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden' : 'lg:col-span-12 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden'}>
              <OptionChainTable
                chain={chain}
                loading={loadingChain}
                selectedContractSymbol={ticket?.quote?.contractSymbol}
                onSelectContract={handleSelectContract}
              />
            </div>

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
                    applyAccountSync(res);
                    setShowAccountStrip(true);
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

          <p className="text-[11px] text-slate-400 dark:text-slate-500">
            SYNTHETIC OPTIONS DATA — Educational paper-trading simulation only. Prices and Greeks are
            Black-Scholes model generated from the simulated underlying quote.
          </p>
        </div>
      )}
    </Card>
  );
}
