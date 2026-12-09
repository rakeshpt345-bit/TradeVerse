import {
  Activity,
  AlertCircle,
  Ban,
  CheckCircle2,
  Clock,
  ReceiptText,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import Card from '../components/ui/Card';
import { applySimulatedMarketStep } from '../redux/features/marketSlice';
import { cancelPendingOrder } from '../redux/features/ordersSlice';
import { formatINR, formatTimestamp } from '../utils/formatters';

const STATUS_BADGE = {
  EXECUTED: {
    label: 'Executed',
    icon: CheckCircle2,
    classes: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30',
  },
  PENDING: {
    label: 'Pending',
    icon: Clock,
    classes: 'bg-amber-500/15 text-amber-500 border-amber-500/30',
  },
  CANCELLED: {
    label: 'Cancelled',
    icon: XCircle,
    classes: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
  },
  REJECTED: {
    label: 'Rejected',
    icon: AlertCircle,
    classes: 'bg-rose-500/15 text-rose-500 border-rose-500/30',
  },
};

export default function Orders() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { items: orders, transactions } = useSelector((state) => state.orders);

  const [viewMode, setViewMode] = useState('orders');
  const [sideFilter, setSideFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const filteredOrders = useMemo(
    () =>
      orders.filter((ord) => {
        const matchSide = sideFilter === 'ALL' || ord.side === sideFilter;
        const matchStatus = statusFilter === 'ALL' || ord.status === statusFilter;
        return matchSide && matchStatus;
      }),
    [orders, sideFilter, statusFilter]
  );

  const filteredTransactions = useMemo(
    () =>
      transactions.filter((txn) => sideFilter === 'ALL' || txn.side === sideFilter),
    [transactions, sideFilter]
  );

  const counts = useMemo(
    () => ({
      all: orders.length,
      executed: orders.filter((o) => o.status === 'EXECUTED').length,
      pending: orders.filter((o) => o.status === 'PENDING').length,
      cancelled: orders.filter((o) => o.status === 'CANCELLED').length,
      rejected: orders.filter((o) => o.status === 'REJECTED').length,
    }),
    [orders]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white">
            Orders &amp; Transactions
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Review executed, pending, cancelled, and rejected virtual orders and ledger entries.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {counts.pending > 0 && (
            <button
              type="button"
              onClick={() => dispatch(applySimulatedMarketStep())}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl tv-card text-xs font-semibold text-amber-500 hover:border-amber-500/40"
            >
              <Activity className="w-3.5 h-3.5" />
              Step Simulated Prices
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate('/trade')}
            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold shadow-md shadow-emerald-500/20"
          >
            + Place New Order
          </button>
        </div>
      </div>

      {/* Mode Switch + Filters Bar */}
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0b1222] border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('orders')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                viewMode === 'orders'
                  ? 'bg-emerald-500 text-white'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Order Book ({orders.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('transactions')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                viewMode === 'transactions'
                  ? 'bg-emerald-500 text-white'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Transactions ({transactions.length})
            </button>
          </div>

          {viewMode === 'orders' && (
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { id: 'ALL', label: `All (${counts.all})` },
                { id: 'EXECUTED', label: `Executed (${counts.executed})` },
                { id: 'PENDING', label: `Pending (${counts.pending})` },
                { id: 'CANCELLED', label: `Cancelled (${counts.cancelled})` },
                { id: 'REJECTED', label: `Rejected (${counts.rejected})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                    statusFilter === tab.id
                      ? 'bg-sky-500/20 text-sky-600 dark:text-sky-300 border border-sky-500/40'
                      : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0b1222] border border-slate-200 dark:border-slate-800">
          {['ALL', 'BUY', 'SELL'].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSideFilter(s)}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                sideFilter === s
                  ? s === 'SELL'
                    ? 'bg-rose-500 text-white'
                    : 'bg-emerald-500 text-white'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </Card>

      {/* Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          {viewMode === 'orders' ? (
            filteredOrders.length === 0 ? (
              <div className="py-14 text-center space-y-2">
                <ReceiptText className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                  No orders found for the selected filters.
                </p>
              </div>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-[#0b1222]/80 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-3.5 px-4 font-semibold">Order ID / Time</th>
                    <th className="py-3.5 px-3 font-semibold">Stock</th>
                    <th className="py-3.5 px-3 font-semibold">Side &amp; Type</th>
                    <th className="py-3.5 px-3 font-semibold text-right">Qty</th>
                    <th className="py-3.5 px-3 font-semibold text-right">Price</th>
                    <th className="py-3.5 px-3 font-semibold text-right hidden md:table-cell">
                      Value &amp; Fees
                    </th>
                    <th className="py-3.5 px-3 font-semibold text-center">Status</th>
                    <th className="py-3.5 px-4 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {filteredOrders.map((ord) => {
                    const badge = STATUS_BADGE[ord.status] || STATUS_BADGE.EXECUTED;
                    const StatusIcon = badge.icon;
                    return (
                      <tr
                        key={ord.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3.5 px-4">
                          <p className="font-mono-num font-semibold text-xs text-slate-900 dark:text-white">
                            {ord.id}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {formatTimestamp(ord.timestamp)}
                          </p>
                        </td>
                        <td className="py-3.5 px-3">
                          <p className="font-bold text-slate-900 dark:text-white">{ord.symbol}</p>
                          <p className="text-[11px] text-slate-400">{ord.exchange}</p>
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                ord.side === 'BUY'
                                  ? 'bg-emerald-500/15 text-emerald-500'
                                  : 'bg-rose-500/15 text-rose-500'
                              }`}
                            >
                              {ord.side}
                            </span>
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              {ord.orderType}
                            </span>
                          </div>
                          {ord.rejectionReason && (
                            <p className="text-[10px] text-rose-500 mt-0.5 max-w-[200px]">
                              {ord.rejectionReason}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono-num font-semibold">
                          {ord.quantity}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono-num font-semibold text-slate-900 dark:text-white">
                          {formatINR(ord.price)}
                        </td>
                        <td className="py-3.5 px-3 text-right hidden md:table-cell">
                          <p className="font-mono-num font-semibold text-slate-900 dark:text-white">
                            {formatINR(ord.totalValue)}
                          </p>
                          <p className="text-[11px] font-mono-num text-slate-400">
                            Fees: {formatINR(ord.charges || 0)}
                          </p>
                        </td>
                        <td className="py-3.5 px-3 text-center">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${badge.classes}`}
                          >
                            <StatusIcon className="w-3 h-3" />
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          {ord.status === 'PENDING' ? (
                            <button
                              type="button"
                              onClick={() => dispatch(cancelPendingOrder(ord.id))}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500 text-rose-500 hover:text-white text-xs font-semibold transition-colors"
                            >
                              <Ban className="w-3 h-3" />
                              Cancel
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                navigate(`/stocks/${ord.symbol}?exchange=${ord.exchange}`)
                              }
                              className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
                            >
                              View Stock
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )
          ) : filteredTransactions.length === 0 ? (
            <div className="py-14 text-center space-y-2">
              <ReceiptText className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                No executed transactions recorded yet.
              </p>
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-[#0b1222]/80 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-3.5 px-4 font-semibold">Txn ID / Time</th>
                  <th className="py-3.5 px-3 font-semibold">Stock</th>
                  <th className="py-3.5 px-3 font-semibold">Side</th>
                  <th className="py-3.5 px-3 font-semibold text-right">Qty × Price</th>
                  <th className="py-3.5 px-3 font-semibold text-right">Charges</th>
                  <th className="py-3.5 px-3 font-semibold text-right">Net Cash Flow</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Realized P&amp;L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {filteredTransactions.map((txn) => (
                  <tr key={txn.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3.5 px-4">
                      <p className="font-mono-num font-semibold text-xs text-slate-900 dark:text-white">
                        {txn.id}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {formatTimestamp(txn.timestamp)} • {txn.orderId}
                      </p>
                    </td>
                    <td className="py-3.5 px-3">
                      <p className="font-bold text-slate-900 dark:text-white">{txn.symbol}</p>
                      <p className="text-[11px] text-slate-400">{txn.exchange}</p>
                    </td>
                    <td className="py-3.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          txn.side === 'BUY'
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-rose-500/15 text-rose-500'
                        }`}
                      >
                        {txn.side}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono-num text-xs">
                      {txn.quantity} × {formatINR(txn.price)}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono-num text-xs text-slate-500">
                      {formatINR(txn.charges)}
                    </td>
                    <td
                      className={`py-3.5 px-3 text-right font-mono-num font-bold ${
                        txn.side === 'BUY' ? 'text-rose-500' : 'text-emerald-500'
                      }`}
                    >
                      {txn.side === 'BUY' ? '-' : '+'}
                      {formatINR(txn.netAmount)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num font-semibold">
                      {txn.side === 'SELL' ? (
                        <span
                          className={
                            txn.realizedPnL >= 0 ? 'text-emerald-500' : 'text-rose-500'
                          }
                        >
                          {formatINR(txn.realizedPnL, { showSign: true })}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>
    </div>
  );
}
