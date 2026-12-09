import { ArrowUpRight, CheckCircle2, Clock, Star, X } from 'lucide-react';
import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import {
  setSelectedExchange,
  setSelectedSymbol,
} from '../../redux/features/marketSlice';
import { dismissOrderFeedback } from '../../redux/features/ordersSlice';
import { getStockPrice } from '../../services/mockData';
import { formatINR } from '../../utils/formatters';
import PriceDelta from '../common/PriceDelta';
import Card from '../ui/Card';

export default function CenterActivityCard() {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const { lastFeedback, items: orders } = useSelector((state) => state.orders);
  const watchlistItems = useSelector((state) => state.watchlist.items);
  const stocks = useSelector((state) => state.market.stocks);

  const [activeTab, setActiveTab] = useState('transactions');

  if (lastFeedback) {
    const isBuy = lastFeedback.side === 'BUY';
    const isPending = lastFeedback.status === 'PENDING';
    return (
      <Card className="p-5 flex flex-col items-center justify-center text-center relative h-full min-h-[225px] border-emerald-500/25">
        <button
          type="button"
          onClick={() => dispatch(dismissOrderFeedback())}
          aria-label="Dismiss order status"
          className="absolute top-3.5 right-3.5 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div
          className={`h-14 w-14 rounded-full flex items-center justify-center mb-3 border ${
            isPending
              ? 'bg-amber-500/15 border-amber-500/40 text-amber-400'
              : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
          }`}
        >
          {isPending ? <Clock className="w-7 h-7" /> : <CheckCircle2 className="w-7 h-7" />}
        </div>

        <h3 className="text-lg font-display font-bold text-slate-900 dark:text-white">
          {isPending ? 'Limit Order Pending!' : 'Order Executed!'}
        </h3>
        <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-[240px] leading-relaxed">
          {isPending ? 'Queued' : isBuy ? 'Bought' : 'Sold'}{' '}
          <span className="font-semibold text-slate-900 dark:text-white">
            {lastFeedback.quantity} shares
          </span>{' '}
          of{' '}
          <span className="font-semibold text-slate-900 dark:text-white">
            {lastFeedback.symbol} ({lastFeedback.exchange})
          </span>{' '}
          at <span className="font-mono-num font-semibold">{formatINR(lastFeedback.price)}</span>
        </p>

        <button
          type="button"
          onClick={() => dispatch(dismissOrderFeedback())}
          className="mt-4 w-full max-w-[210px] py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-white font-bold text-sm shadow-lg shadow-emerald-500/25 transition-all"
        >
          OK
        </button>
      </Card>
    );
  }

  const watchlistStocks = watchlistItems
    .map((entry) => {
      const stock = stocks.find((s) => s.symbol === entry.symbol);
      if (!stock) return null;
      return {
        ...stock,
        watchKey: entry.key,
        watchExchange: entry.exchange,
        exchangePrice: getStockPrice(stock, entry.exchange),
      };
    })
    .filter(Boolean)
    .slice(0, 4);

  return (
    <Card className="p-4 sm:p-5 flex flex-col justify-between h-full">
      <div>
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0b1222] border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setActiveTab('transactions')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                activeTab === 'transactions'
                  ? 'bg-emerald-500 text-white'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Recent Orders
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('watchlist')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                activeTab === 'watchlist'
                  ? 'bg-emerald-500 text-white'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Watchlist
            </button>
          </div>
          <button
            type="button"
            onClick={() => navigate(activeTab === 'transactions' ? '/orders' : '/watchlist')}
            className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
          >
            View All →
          </button>
        </div>

        {activeTab === 'transactions' ? (
          orders.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              No orders placed yet. Use the Buy/Sell panel to simulate your first trade.
            </div>
          ) : (
            <div className="space-y-2">
              {orders.slice(0, 3).map((ord) => (
                <div
                  key={ord.id}
                  className="flex items-center justify-between py-1.5 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/60 dark:border-slate-800/70 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-1.5 py-0.5 rounded font-bold text-[10px] ${
                        ord.side === 'BUY'
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : 'bg-rose-500/15 text-rose-500'
                      }`}
                    >
                      {ord.side}
                    </span>
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {ord.symbol} ({ord.exchange}) × {ord.quantity}
                      </p>
                      <p className="text-[10px] text-slate-400">{ord.status}</p>
                    </div>
                  </div>
                  <span className="font-mono-num font-semibold text-slate-800 dark:text-slate-200">
                    {formatINR(ord.price)}
                  </span>
                </div>
              ))}
            </div>
          )
        ) : watchlistStocks.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            Your watchlist is empty. Star any stock to track it here.
          </div>
        ) : (
          <div className="space-y-2">
            {watchlistStocks.map((st) => (
              <button
                key={st.watchKey}
                type="button"
                onClick={() => {
                  dispatch(setSelectedSymbol(st.symbol));
                  dispatch(setSelectedExchange(st.watchExchange));
                }}
                className="w-full flex items-center justify-between py-1.5 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/50 hover:bg-slate-100 dark:hover:bg-slate-800/70 border border-slate-200/60 dark:border-slate-800/70 text-xs transition-colors"
              >
                <div className="flex items-center gap-2">
                  <Star className="w-3.5 h-3.5 text-amber-400 fill-current" />
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {st.symbol}{' '}
                    <span className="text-[10px] text-slate-400">({st.watchExchange})</span>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-num font-semibold text-slate-800 dark:text-slate-200">
                    {formatINR(st.exchangePrice)}
                  </span>
                  <PriceDelta changePercent={st.changePercent} showAmount={false} size="xs" />
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 gap-2 pt-3 mt-2 border-t border-slate-200/70 dark:border-slate-800/70">
        <button
          type="button"
          onClick={() => navigate('/markets')}
          className="flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 hover:bg-emerald-500/15 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
        >
          <span>Explore Markets</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => navigate('/trade')}
          className="flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-xs font-semibold text-emerald-600 dark:text-emerald-400 transition-colors"
        >
          <span>Trade Desk</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </Card>
  );
}
