import {
  Activity,
  AlertTriangle,
  Clock,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  StepForward,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import CandlestickChart from '../components/market/CandlestickChart';
import Card from '../components/ui/Card';
import { simulationService } from '../services/simulationService';
import { marketSocketService } from '../services/socketService';
import { formatINR } from '../utils/formatters';

export default function Simulation() {
  const stocks = useSelector((state) => state.market.stocks);
  const [clock, setClock] = useState(null);
  const [eligibility, setEligibility] = useState(null);

  // Replay State
  const [presets, setPresets] = useState([]);
  const [savedSessions, setSavedSessions] = useState([]);
  const [selectedSymbol, setSelectedSymbol] = useState('RELIANCE');
  const [selectedTimeframe, setSelectedTimeframe] = useState('5m');
  const [activeReplay, setActiveReplay] = useState(null); // { session, candles, currentCandle, orders }

  // Isolated Replay Trade Form
  const [orderSide, setOrderSide] = useState('BUY');
  const [orderType, setOrderType] = useState('MARKET');
  const [quantity, setQuantity] = useState('5');
  const [limitPrice, setLimitPrice] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const loadHeaderState = useCallback(async () => {
    try {
      const [clockRes, eligRes, listRes] = await Promise.all([
        simulationService.getClock(),
        simulationService.getEligibility(),
        simulationService.listReplaySessions(),
      ]);
      setClock(clockRes.clock);
      setEligibility(eligRes.eligibility);
      setPresets(listRes.presets || []);
      setSavedSessions(listRes.sessions || []);
    } catch (err) {
      setErrorMsg(err.message || 'Unable to load simulation controls.');
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const [clockRes, eligRes, listRes] = await Promise.all([
          simulationService.getClock(),
          simulationService.getEligibility(),
          simulationService.listReplaySessions(),
        ]);
        if (!active) return;
        setClock(clockRes.clock);
        setEligibility(eligRes.eligibility);
        setPresets(listRes.presets || []);
        setSavedSessions(listRes.sessions || []);
      } catch (err) {
        if (active) setErrorMsg(err.message || 'Unable to load simulation controls.');
      }
    }
    init();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onMarketStatus = (nextClock) => setClock(nextClock);
    const onReplayTick = (payload) => {
      if (payload?.session?.id) {
        setActiveReplay((prev) =>
          prev?.session?.id === payload.session.id ? payload : prev
        );
      }
    };
    const onReplayStatus = (sessionSummary) => {
      setActiveReplay((prev) =>
        prev?.session?.id === sessionSummary.id
          ? { ...prev, session: sessionSummary }
          : prev
      );
    };

    marketSocketService.onEvent('market:status', onMarketStatus);
    marketSocketService.onEvent('replay:tick', onReplayTick);
    marketSocketService.onEvent('replay:status', onReplayStatus);
    return () => {
      marketSocketService.offEvent('market:status', onMarketStatus);
      marketSocketService.offEvent('replay:tick', onReplayTick);
      marketSocketService.offEvent('replay:status', onReplayStatus);
    };
  }, []);

  const handleClockToggle = async () => {
    setErrorMsg('');
    try {
      const res = clock?.paused
        ? await simulationService.resumeClock()
        : await simulationService.pauseClock();
      setClock(res.clock);
    } catch (err) {
      setErrorMsg(err.message || 'Unable to update simulation clock.');
    }
  };

  const handleClockSpeed = async (speed) => {
    setErrorMsg('');
    try {
      const res = await simulationService.setClockSpeed(speed);
      setClock(res.clock);
    } catch (err) {
      setErrorMsg(err.message || 'Unable to set clock speed.');
    }
  };

  const handleCreateReplay = async (symbolOverride, tfOverride) => {
    setBusy(true);
    setErrorMsg('');
    setMessage('');
    try {
      const res = await simulationService.createReplaySession({
        symbol: symbolOverride || selectedSymbol,
        timeframe: tfOverride || selectedTimeframe,
        exchange: 'NSE',
        totalCandles: 60,
      });
      setActiveReplay(res);
      setMessage(`Started isolated replay session for ${res.session.symbol}.`);
      loadHeaderState();
    } catch (err) {
      setErrorMsg(err.message || 'Could not start replay session.');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenSavedSession = async (sessionId) => {
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await simulationService.getReplaySession(sessionId);
      setActiveReplay(res);
    } catch (err) {
      setErrorMsg(err.message || 'Unable to restore replay session.');
    } finally {
      setBusy(false);
    }
  };

  const handleReplayControl = async (action, body = {}) => {
    if (!activeReplay?.session?.id) return;
    setErrorMsg('');
    try {
      const res = await simulationService.controlReplay(activeReplay.session.id, action, body);
      setActiveReplay(res);
    } catch (err) {
      setErrorMsg(err.message || 'Replay action failed.');
    }
  };

  const handleReplayOrder = async (e) => {
    e.preventDefault();
    if (!activeReplay?.session?.id) return;
    setBusy(true);
    setErrorMsg('');
    setMessage('');
    try {
      const res = await simulationService.placeReplayOrder(activeReplay.session.id, {
        side: orderSide,
        orderType,
        quantity: Number(quantity),
        limitPrice: orderType === 'LIMIT' ? Number(limitPrice) : undefined,
      });
      setActiveReplay(res);
      setMessage(
        `Replay ${res.order.status}: ${res.order.side} ${res.order.quantity} ${res.order.symbol}`
      );
    } catch (err) {
      setErrorMsg(err.message || 'Replay order rejected.');
    } finally {
      setBusy(false);
    }
  };

  const handleCancelReplayOrder = async (orderId) => {
    if (!activeReplay?.session?.id) return;
    try {
      const res = await simulationService.cancelReplayOrder(activeReplay.session.id, orderId);
      setActiveReplay(res);
    } catch (err) {
      setErrorMsg(err.message || 'Unable to cancel replay order.');
    }
  };

  const session = activeReplay?.session;

  return (
    <div className="space-y-5">
      {/* Centralized Market Clock & Data Source Governance */}
      <Card className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#00B386]" />
              <h1 className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white">
                Market Simulation &amp; Historical Replay
              </h1>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-[#00B386]">
                SIMULATED MARKET • SYNTHETIC DATA
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Timezone: <strong>{clock?.timezone || 'Asia/Kolkata'}</strong> • Window:{' '}
              {clock?.sessionStartIst || '09:15'}–{clock?.sessionEndIst || '15:30'} IST • Status:{' '}
              <strong className={clock?.paused ? 'text-amber-500' : 'text-[#00B386]'}>
                {clock?.marketStatus || 'SIMULATED_OPEN'}
              </strong>{' '}
              ({clock?.tickCount ?? 0} ticks)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleClockToggle}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {clock?.paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              <span>{clock?.paused ? 'Resume Clock' : 'Pause Clock'}</span>
            </button>

            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
              {[1, 2, 5, 10].map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => handleClockSpeed(spd)}
                  className={`px-2 py-1 rounded text-[11px] font-bold ${
                    clock?.speed === spd
                      ? 'bg-white dark:bg-slate-900 text-[#00B386]'
                      : 'text-slate-500'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>
          </div>
        </div>

        {eligibility && (
          <div className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#00B386] shrink-0" />
            <span>
              External Exchange Feed: <strong>DISABLED</strong> ({eligibility.licenseStatus}) •{' '}
              {eligibility.notice}
            </span>
          </div>
        )}
      </Card>

      {errorMsg && (
        <div className="px-4 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 text-xs font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {message && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
          {message}
        </div>
      )}

      {/* Session Launcher */}
      <Card className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
              Start Isolated Historical Replay Session
            </h2>
            <p className="text-xs text-slate-500">
              Replay uses an independent ₹10,00,000 practice wallet and never modifies your main
              portfolio or exposes future candles.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedSymbol}
              onChange={(e) => setSelectedSymbol(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
            >
              <option value="NIFTY50">NIFTY 50 (Index)</option>
              <option value="SENSEX">SENSEX (Index)</option>
              <option value="BANKNIFTY">BANKNIFTY (Index)</option>
              {stocks.map((s) => (
                <option key={s.symbol} value={s.symbol}>
                  {s.symbol} — {s.name}
                </option>
              ))}
            </select>

            <select
              value={selectedTimeframe}
              onChange={(e) => setSelectedTimeframe(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
            >
              {['1m', '5m', '15m', '30m', '1h', '1D'].map((tf) => (
                <option key={tf} value={tf}>
                  {tf}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={busy}
              onClick={() => handleCreateReplay()}
              className="px-4 py-1.5 rounded-lg bg-[#00B386] text-white text-xs font-bold hover:bg-[#009973] disabled:opacity-60"
            >
              Create Replay
            </button>
          </div>
        </div>

        {(presets.length > 0 || savedSessions.length > 0) && (
          <div className="flex flex-wrap gap-2">
            {presets.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handleCreateReplay(p.symbol, p.timeframe)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold hover:border-[#00B386]"
              >
                Preset: {p.symbol} ({p.timeframe})
              </button>
            ))}
            {savedSessions.slice(0, 4).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => handleOpenSavedSession(s.id)}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold hover:bg-emerald-500/15"
              >
                Resume {s.symbol} ({s.currentIndex + 1}/{s.totalCandles})
              </button>
            ))}
          </div>
        )}
      </Card>

      {/* Active Replay Workspace */}
      {session && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <Card className="lg:col-span-8 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#00B386]" />
                  <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                    {session.title}
                  </h3>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800">
                    {session.status}
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-mono-num mt-0.5">
                  Candle {session.currentIndex + 1} / {session.totalCandles} • Current Price:{' '}
                  <strong className="text-slate-900 dark:text-white">
                    ₹{Number(session.currentPrice || 0).toFixed(2)}
                  </strong>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {session.status === 'PLAYING' ? (
                  <button
                    type="button"
                    onClick={() => handleReplayControl('pause')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 text-white text-xs font-bold"
                  >
                    <Pause className="w-3.5 h-3.5" /> Pause
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      handleReplayControl(session.status === 'PAUSED' ? 'resume' : 'play')
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#00B386] text-white text-xs font-bold"
                  >
                    <Play className="w-3.5 h-3.5" />{' '}
                    {session.status === 'PAUSED' ? 'Resume' : 'Play'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleReplayControl('step')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                >
                  <StepForward className="w-3.5 h-3.5" /> +1 Bar
                </button>

                <button
                  type="button"
                  onClick={() => handleReplayControl('restart')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-300 text-rose-600 text-xs font-semibold"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Restart
                </button>

                {[1, 2, 5, 10].map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => handleReplayControl('speed', { speed: spd })}
                    className={`px-2 py-1 rounded text-[11px] font-bold border ${
                      session.speed === spd
                        ? 'border-[#00B386] bg-[#E6FAF4] dark:bg-emerald-500/15 text-[#00B386]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            </div>

            {/* Timeline Slider */}
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] font-mono-num text-slate-500">
                <span>Replay Cursor ({session.progressPercent}%)</span>
                <span>{session.currentTimestamp || '—'}</span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(0, (session.totalCandles || 60) - 1)}
                value={session.currentIndex}
                onChange={(e) => handleReplayControl('seek', { index: Number(e.target.value) })}
                className="w-full accent-[#00B386]"
              />
            </div>

            <CandlestickChart
              candles={activeReplay.candles || []}
              symbol={session.symbol}
              timeframe={session.timeframe}
              height={320}
              showVolume
            />
          </Card>

          {/* Isolated Replay Order Ticket & Portfolio Summary */}
          <Card className="lg:col-span-4 p-4 sm:p-5 space-y-4">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 space-y-1.5 text-xs font-mono-num">
              <div className="text-[10px] font-sans font-bold uppercase text-[#00B386]">
                Isolated Replay Wallet (Separate from Main Portfolio)
              </div>
              <div className="flex justify-between">
                <span>Cash:</span>
                <strong>{formatINR(session.wallet.availableBalance)}</strong>
              </div>
              <div className="flex justify-between">
                <span>Equity:</span>
                <strong>{formatINR(session.wallet.equity)}</strong>
              </div>
              <div className="flex justify-between">
                <span>Realized P&amp;L:</span>
                <strong
                  className={session.wallet.realizedPnL >= 0 ? 'text-[#00B386]' : 'text-rose-500'}
                >
                  {formatINR(session.wallet.realizedPnL)}
                </strong>
              </div>
            </div>

            <form onSubmit={handleReplayOrder} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {['BUY', 'SELL'].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setOrderSide(s)}
                    className={`py-1.5 rounded-lg text-xs font-bold ${
                      orderSide === s
                        ? s === 'BUY'
                          ? 'bg-[#00B386] text-white'
                          : 'bg-rose-500 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2">
                {['MARKET', 'LIMIT'].map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setOrderType(t)}
                    className={`py-1.5 rounded-lg text-xs font-bold border ${
                      orderType === t
                        ? 'border-[#00B386] text-[#00B386]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <input
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="Quantity"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono-num"
              />

              {orderType === 'LIMIT' && (
                <input
                  type="number"
                  step="0.05"
                  min="0.05"
                  value={limitPrice}
                  onChange={(e) => setLimitPrice(e.target.value)}
                  placeholder="Limit Price (₹)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono-num"
                  required
                />
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-[#00B386] text-white text-xs font-bold hover:bg-[#009973]"
              >
                Place Replay {orderSide}
              </button>
            </form>

            {session.positions?.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                <div className="font-bold">Replay Position</div>
                {session.positions.map((pos) => (
                  <div
                    key={`${pos.symbol}:${pos.exchange}`}
                    className="flex justify-between font-mono-num"
                  >
                    <span>
                      {pos.symbol} × {pos.quantity}
                    </span>
                    <span className={pos.unrealizedPnL >= 0 ? 'text-[#00B386]' : 'text-rose-500'}>
                      {formatINR(pos.unrealizedPnL)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {activeReplay.orders?.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px]">
                <div className="font-bold">Replay Orders</div>
                <div className="max-h-40 overflow-y-auto space-y-1">
                  {activeReplay.orders.map((ord) => (
                    <div
                      key={ord.id}
                      className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800"
                    >
                      <span>
                        {ord.side} {ord.quantity} @ ₹{ord.executionPrice || ord.limitPrice} ({ord.status})
                      </span>
                      {ord.status === 'PENDING' && (
                        <button
                          type="button"
                          onClick={() => handleCancelReplayOrder(ord.id)}
                          className="text-rose-500 font-semibold"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
