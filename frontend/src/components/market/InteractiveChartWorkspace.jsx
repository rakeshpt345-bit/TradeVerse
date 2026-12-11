import {
  Activity,
  AreaChart as AreaChartIcon,
  BarChart2,
  Bookmark,
  CandlestickChart as CandleIcon,
  Check,
  Expand,
  LineChart as LineChartIcon,
  Maximize2,
  Minimize2,
  Minus,
  MousePointer2,
  MoveRight,
  PanelRight,
  Plus,
  Redo2,
  SeparatorVertical,
  Square,
  Star,
  Trash2,
  TrendingUp,
  Undo2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { useChartAnnotations } from '../../hooks/useChartAnnotations';
import { useStockCandles } from '../../hooks/useStockCandles';
import { setSelectedExchange } from '../../redux/features/marketSlice';
import { toggleWatchlist } from '../../redux/features/watchlistSlice';
import { getStockPrice } from '../../services/mockData';
import { DRAWING_COLORS, LEVEL_PRESETS } from '../../utils/chartAnnotationsHistory';
import { formatChartDate } from '../../utils/chartCoords';
import {
  INDEX_TERMINAL_TIMEFRAMES,
  INTRADAY_TIMEFRAMES,
  TERMINAL_TIMEFRAMES,
} from '../../utils/constants';
import { formatINR, formatNumber, formatVolume } from '../../utils/formatters';
import { createHoldingKey } from '../../utils/money';
import PriceDelta from '../common/PriceDelta';
import StockBadge from '../common/StockBadge';
import CandlestickChart from './CandlestickChart';

const DRAWING_TOOLS = [
  { id: 'CURSOR', label: 'Cursor (Pan/Zoom)', short: 'Cursor', icon: MousePointer2 },
  { id: 'HLINE', label: 'Horizontal Line', short: 'H-Line', icon: Minus },
  { id: 'HRAY', label: 'Horizontal Ray', short: 'Ray', icon: MoveRight },
  { id: 'TRENDLINE', label: 'Trend Line', short: 'Trend', icon: TrendingUp },
  { id: 'VLINE', label: 'Vertical Line', short: 'V-Line', icon: SeparatorVertical },
  { id: 'RECTANGLE', label: 'Rectangle Zone', short: 'Rect', icon: Square },
];

const LEVEL_TOOLS = [
  { id: 'LEVEL_SUPPORT', type: 'SUPPORT', label: 'Support' },
  { id: 'LEVEL_RESISTANCE', type: 'RESISTANCE', label: 'Resistance' },
  { id: 'LEVEL_ENTRY', type: 'ENTRY', label: 'Entry' },
  { id: 'LEVEL_STOP_LOSS', type: 'STOP_LOSS', label: 'Stop Loss' },
  { id: 'LEVEL_TARGET', type: 'TARGET', label: 'Target' },
];

const CHART_TYPES = [
  { id: 'CANDLE', label: 'Candles', icon: CandleIcon },
  { id: 'LINE', label: 'Line', icon: LineChartIcon },
  { id: 'AREA', label: 'Area', icon: AreaChartIcon },
];

export default function InteractiveChartWorkspace({
  stock,
  mode = 'stock',
  exchange: propExchange,
  timeframe: controlledTimeframe,
  onTimeframeChange,
  onExchangeChange,
  inlineHeight = 310,
  showToolsInline = false,
  showBottomStats = false,
}) {
  const isIndex = mode === 'index';
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { selectedExchange } = useSelector((state) => state.market);
  const watchlistItems = useSelector((state) => state.watchlist.items);

  const activeExchange = propExchange || stock?.exchange || selectedExchange;
  const exchangePrice = stock
    ? isIndex
      ? Number(stock.value ?? stock.price ?? 0)
      : getStockPrice(stock, activeExchange)
    : 0;
  const formatVal = (val) => (isIndex ? formatNumber(val, 2) : formatINR(val));

  const [localTimeframe, setLocalTimeframe] = useState(controlledTimeframe || '1D');
  const timeframe = controlledTimeframe || localTimeframe;
  const setTimeframe = (nextTf) => {
    if (onTimeframeChange) onTimeframeChange(nextTf);
    setLocalTimeframe(nextTf);
  };

  const [chartType, setChartType] = useState('CANDLE');
  const [showVolume, setShowVolume] = useState(true);
  const [showSMA, setShowSMA] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [toolsVisible, setToolsVisible] = useState(showToolsInline);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [activeTool, setActiveTool] = useState('CURSOR');
  const [toolColor, setToolColor] = useState('#00B386');
  const [toolLabel, setToolLabel] = useState('');
  const [crosshair, setCrosshair] = useState(null);

  // Manual level entry form in Inspector
  const [manualLevelType, setManualLevelType] = useState('SUPPORT');
  const [manualLevelPrice, setManualLevelPrice] = useState('');
  const [manualLevelLabel, setManualLevelLabel] = useState('');

  const {
    candles,
    loading: candlesLoading,
    unsupportedMessage,
    errorMessage,
    errorType,
    dataSource,
    retry: retryCandles,
  } = useStockCandles({
    symbol: stock?.symbol,
    timeframe,
    exchange: activeExchange,
    livePrice: exchangePrice,
    mode,
    initialCandles: stock?.candles,
  });

  const {
    drawings,
    levels,
    selectedId,
    setSelectedId,
    canUndo,
    canRedo,
    saveStatus,
    saveError,
    addDrawing,
    updateDrawing,
    addLevel,
    updateLevel,
    deleteItem,
    deleteSelected,
    clearAll,
    undo,
    redo,
  } = useChartAnnotations(stock?.symbol);

  // Lock body scroll in fullscreen and support Escape / Undo / Redo / Delete shortcuts
  useEffect(() => {
    if (!isFullscreen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isFullscreen]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      const isInput = tag === 'input' || tag === 'textarea' || tag === 'select';

      if (e.key === 'Escape') {
        if (isFullscreen) {
          e.preventDefault();
          setIsFullscreen(false);
          return;
        }
        if (activeTool !== 'CURSOR') {
          setActiveTool('CURSOR');
        }
        return;
      }

      if (isInput) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          redo();
        } else {
          undo();
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
        e.preventDefault();
        deleteSelected();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullscreen, activeTool, selectedId, undo, redo, deleteSelected]);

  if (!stock) {
    return (
      <div className="p-8 text-center text-sm text-slate-400">
        Loading interactive chart...
      </div>
    );
  }

  const switchExchange = (ex) => {
    if (onExchangeChange) {
      onExchangeChange(ex);
    } else {
      dispatch(setSelectedExchange(ex));
    }
  };

  const watchKey = createHoldingKey(stock.symbol, activeExchange);
  const isWatchlisted = watchlistItems.some((item) => item.key === watchKey);

  const selectedDrawing = drawings.find((d) => d.id === selectedId) || null;
  const selectedLevel = levels.find((l) => l.id === selectedId) || null;
  const totalAnnotations = drawings.length + levels.length;

  const handleAddManualLevel = (e) => {
    e.preventDefault();
    const numericPrice = Number(manualLevelPrice);
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) return;
    const preset = LEVEL_PRESETS[manualLevelType] || LEVEL_PRESETS.SUPPORT;
    addLevel({
      id: `lvl-${Date.now().toString(36)}`,
      levelType: manualLevelType,
      price: Number(numericPrice.toFixed(2)),
      color: preset.color,
      label: manualLevelLabel.trim() || preset.label,
    });
    setManualLevelPrice('');
    setManualLevelLabel('');
  };

  const showDrawingBar = isFullscreen || toolsVisible;

  const workspaceContent = (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 flex flex-col bg-white dark:bg-[#070c18] text-slate-900 dark:text-slate-100'
          : 'flex flex-col h-full space-y-3'
      }
      role={isFullscreen ? 'dialog' : undefined}
      aria-modal={isFullscreen ? 'true' : undefined}
      aria-label={isFullscreen ? `${stock.symbol} Full-Screen Interactive Chart` : undefined}
    >
      {/* TOP BAR */}
      <div
        className={
          isFullscreen
            ? 'px-3 sm:px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b1222] flex flex-wrap items-center justify-between gap-3 shrink-0'
            : 'flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-slate-800/80'
        }
      >
        <div className="flex items-center gap-3 min-w-0">
          <StockBadge
            symbol={stock.symbol}
            shortCode={stock.shortCode}
            badgeBg={stock.badgeBg}
            size={isFullscreen ? 'md' : 'lg'}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white truncate">
                {isIndex ? stock.name : stock.symbol}
              </h2>
              {isIndex ? (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                  {activeExchange} INDEX
                </span>
              ) : (
                <>
                  <div className="inline-flex rounded-md bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700">
                    {['NSE', 'BSE'].map((ex) => (
                      <button
                        key={ex}
                        type="button"
                        onClick={() => switchExchange(ex)}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold transition-colors ${
                          activeExchange === ex
                            ? 'bg-[#00B386] text-white'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {ex}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      dispatch(toggleWatchlist({ symbol: stock.symbol, exchange: activeExchange }))
                    }
                    title={isWatchlisted ? 'Remove from watchlist' : 'Add to watchlist'}
                    className={`p-1 rounded-lg transition-colors ${
                      isWatchlisted ? 'text-amber-400' : 'text-slate-400 hover:text-amber-400'
                    }`}
                  >
                    <Star className={`w-4 h-4 ${isWatchlisted ? 'fill-current' : ''}`} />
                  </button>
                </>
              )}
              <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                {dataSource}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {isIndex ? `${stock.symbol} • Benchmark Index` : stock.name}
            </p>
          </div>
        </div>

        {/* Crosshair OHLC Live Readout in Fullscreen */}
        {isFullscreen && crosshair && (
          <div className="hidden xl:flex items-center gap-3 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#111b30] border border-slate-200 dark:border-slate-800 text-xs font-mono-num">
            {crosshair.time && (
              <span className="text-slate-500 dark:text-slate-400">
                {formatChartDate(crosshair.time)}
              </span>
            )}
            {typeof crosshair.open === 'number' ? (
              <>
                <span>O: {formatVal(crosshair.open)}</span>
                <span className="text-[#00B386]">H: {formatVal(crosshair.high)}</span>
                <span className="text-rose-500">L: {formatVal(crosshair.low)}</span>
                <span className="font-bold">C: {formatVal(crosshair.close)}</span>
                {typeof crosshair.volume === 'number' && (
                  <span className="text-slate-500">Vol: {formatVolume(crosshair.volume)}</span>
                )}
              </>
            ) : (
              typeof crosshair.price === 'number' && (
                <span className="font-bold">Value: {formatVal(crosshair.price)}</span>
              )
            )}
          </div>
        )}

        <div className="flex items-center gap-3 sm:gap-4 shrink-0">
          <div className="text-right">
            <p
              className={`${
                isFullscreen ? 'text-lg sm:text-xl' : 'text-xl sm:text-2xl'
              } font-display font-bold font-mono-num text-slate-900 dark:text-white`}
            >
              {formatVal(exchangePrice)}
            </p>
            <PriceDelta
              change={stock.change}
              changePercent={stock.changePercent}
              isCurrency={!isIndex}
              size="xs"
            />
          </div>

          {isFullscreen ? (
            <div className="flex items-center gap-2">
              {!isIndex && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setIsFullscreen(false);
                      navigate(`/trade?symbol=${stock.symbol}&exchange=${activeExchange}&side=BUY`);
                    }}
                    className="hidden sm:inline-flex px-3 py-1.5 rounded-lg bg-[#00B386] hover:bg-[#009E76] text-white text-xs font-bold transition-colors"
                  >
                    Buy
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsFullscreen(false);
                      navigate(`/trade?symbol=${stock.symbol}&exchange=${activeExchange}&side=SELL`);
                    }}
                    className="hidden sm:inline-flex px-3 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold transition-colors"
                  >
                    Sell
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setIsFullscreen(false)}
                aria-label="Exit fullscreen chart"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Exit Fullscreen</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsFullscreen(true)}
              aria-label="Open full-screen interactive chart"
              title="Open full-screen chart"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 hover:bg-[#E6FAF4] dark:hover:bg-emerald-500/20 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-[#00B386] border border-slate-200 dark:border-slate-700 transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Full Screen</span>
            </button>
          )}
        </div>
      </div>

      {/* TOOLBAR ROW 1: Timeframes, Chart Types, Indicators, Drawing Toggle */}
      <div
        className={
          isFullscreen
            ? 'px-3 sm:px-5 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b1222]/80 flex flex-wrap items-center justify-between gap-2 shrink-0'
            : 'flex flex-wrap items-center justify-between gap-2'
        }
      >
        {/* Timeframes */}
        <div className="flex items-center gap-1 flex-wrap">
          {(isIndex ? INDEX_TERMINAL_TIMEFRAMES : TERMINAL_TIMEFRAMES).map((tf) => {
            const active = timeframe === tf;
            return (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`px-2 py-1 rounded-md text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#E6FAF4] dark:bg-emerald-500/20 text-[#00B386] dark:text-emerald-400 border border-[#00B386]/40'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 border border-transparent'
                }`}
              >
                {tf}
              </button>
            );
          })}

          <select
            aria-label="Intraday timeframes"
            value={INTRADAY_TIMEFRAMES.includes(timeframe) ? timeframe : ''}
            onChange={(e) => {
              if (e.target.value) setTimeframe(e.target.value);
            }}
            className="ml-1 px-2 py-1 rounded-md text-xs font-medium bg-white dark:bg-[#111b30] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 focus:outline-none focus:border-[#00B386]"
          >
            <option value="">Intraday</option>
            {INTRADAY_TIMEFRAMES.map((tf) => (
              <option key={tf} value={tf}>
                {tf}
              </option>
            ))}
          </select>
        </div>

        {/* Chart Types, Indicators & Toolbar Controls */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Candlestick / Line / Area Selector */}
          <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-[#111b30] border border-slate-200 dark:border-slate-800">
            {CHART_TYPES.map((ct) => {
              const Icon = ct.icon;
              const active = chartType === ct.id;
              return (
                <button
                  key={ct.id}
                  type="button"
                  onClick={() => setChartType(ct.id)}
                  title={`${ct.label} Chart`}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-white dark:bg-slate-800 text-[#00B386] dark:text-emerald-400 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{ct.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowVolume((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors ${
              showVolume
                ? 'bg-[#E6FAF4] dark:bg-emerald-500/15 border-[#00B386]/40 text-[#00B386] dark:text-emerald-400'
                : 'border-slate-200 dark:border-slate-700 text-slate-500'
            }`}
          >
            <BarChart2 className="w-3.5 h-3.5" />
            <span>Vol</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSMA((s) => !s)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors ${
              showSMA
                ? 'bg-sky-50 dark:bg-sky-500/15 border-sky-400/50 text-sky-600 dark:text-sky-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-500'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>SMA(10)</span>
          </button>

          {!isFullscreen && (
            <button
              type="button"
              onClick={() => setToolsVisible((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors ${
                toolsVisible
                  ? 'bg-[#E6FAF4] dark:bg-emerald-500/15 border-[#00B386]/40 text-[#00B386] dark:text-emerald-400'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Tools ({totalAnnotations})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setInspectorOpen((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors ${
              inspectorOpen
                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            <PanelRight className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Levels ({totalAnnotations})</span>
          </button>
        </div>
      </div>

      {/* TOOLBAR ROW 2: Drawing Tools, Support/Resistance Levels, Undo/Redo, Color/Label */}
      {showDrawingBar && (
        <div
          className={
            isFullscreen
              ? 'px-3 sm:px-5 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b1222] flex flex-wrap items-center justify-between gap-2 shrink-0'
              : 'p-2.5 rounded-xl bg-slate-50 dark:bg-[#0b1222] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2'
          }
        >
          {/* Drawing Tools */}
          <div className="flex items-center gap-1 flex-wrap">
            {DRAWING_TOOLS.map((tool) => {
              const Icon = tool.icon;
              const active = activeTool === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => setActiveTool(tool.id)}
                  title={tool.label}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium border transition-colors ${
                    active
                      ? 'bg-[#00B386] text-white border-[#00B386]'
                      : 'bg-white dark:bg-[#111b30] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#00B386]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">{tool.short}</span>
                </button>
              );
            })}

            <span className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-1" aria-hidden="true" />

            {/* S/R & Plan Levels */}
            {LEVEL_TOOLS.map((lvl) => {
              const active = activeTool === lvl.id;
              const preset = LEVEL_PRESETS[lvl.type];
              return (
                <button
                  key={lvl.id}
                  type="button"
                  onClick={() => setActiveTool(lvl.id)}
                  title={`Click chart to place ${lvl.label} level`}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                    active
                      ? 'text-white border-transparent'
                      : 'bg-white dark:bg-[#111b30] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-slate-400'
                  }`}
                  style={
                    active
                      ? { backgroundColor: preset.color }
                      : { borderLeftWidth: '3px', borderLeftColor: preset.color }
                  }
                >
                  <Bookmark className="w-3 h-3" />
                  <span>{lvl.label}</span>
                </button>
              );
            })}
          </div>

          {/* Color, Label, Undo, Redo, Delete, Clear */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="flex items-center gap-1 mr-1">
              {DRAWING_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setToolColor(hex)}
                  aria-label={`Select color ${hex}`}
                  className={`h-4 w-4 rounded-full border transition-transform ${
                    toolColor === hex ? 'scale-125 ring-2 ring-offset-1 ring-slate-400' : 'opacity-80'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>

            <input
              type="text"
              value={toolLabel}
              onChange={(e) => setToolLabel(e.target.value)}
              maxLength={32}
              placeholder="Label (optional)"
              aria-label="Drawing or level label"
              className="w-28 px-2 py-1 rounded-md text-xs bg-white dark:bg-[#111b30] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#00B386]"
            />

            <button
              type="button"
              onClick={undo}
              disabled={!canUndo}
              title="Undo (Ctrl+Z)"
              aria-label="Undo drawing"
              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111b30] text-slate-600 dark:text-slate-300 disabled:opacity-40 hover:border-[#00B386]"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={!canRedo}
              title="Redo (Ctrl+Y)"
              aria-label="Redo drawing"
              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111b30] text-slate-600 dark:text-slate-300 disabled:opacity-40 hover:border-[#00B386]"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={deleteSelected}
              disabled={!selectedId}
              title="Delete selected drawing or level"
              aria-label="Delete selected annotation"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111b30] text-rose-500 disabled:opacity-40 hover:bg-rose-50 dark:hover:bg-rose-500/10 text-xs font-semibold"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Delete</span>
            </button>
            <button
              type="button"
              onClick={clearAll}
              disabled={totalAnnotations === 0}
              title="Clear all drawings and levels"
              className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111b30] text-slate-600 dark:text-slate-300 disabled:opacity-40 hover:text-rose-500 text-xs font-semibold"
            >
              Clear All
            </button>

            <span className="text-[11px] font-medium text-slate-400 ml-1">
              {saveStatus === 'saving'
                ? 'Saving...'
                : saveStatus === 'saved'
                ? 'Saved'
                : saveStatus === 'error'
                ? 'Sync Error'
                : ''}
            </span>
          </div>
        </div>
      )}

      {/* MAIN CHART CANVAS + INSPECTOR DRAWER */}
      <div
        className={`flex flex-col lg:flex-row min-h-0 ${
          isFullscreen ? 'flex-1 overflow-hidden' : ''
        }`}
      >
        <div
          className={`relative flex-1 min-w-0 flex flex-col ${
            isFullscreen ? 'min-h-[280px] flex-1' : ''
          }`}
        >
          {/* Active Tool Instruction Pill */}
          {activeTool !== 'CURSOR' && (
            <div className="absolute top-2.5 left-3 z-20 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900/90 text-white text-[11px] font-medium shadow-md">
              <span>
                {activeTool === 'TRENDLINE' || activeTool === 'RECTANGLE'
                  ? `Click start & end points on chart (${activeTool})`
                  : `Click anywhere on chart to place ${activeTool.replace('LEVEL_', '')}`}
              </span>
              <button
                type="button"
                onClick={() => setActiveTool('CURSOR')}
                className="text-emerald-300 hover:underline font-semibold"
              >
                Done
              </button>
            </div>
          )}

          {unsupportedMessage ? (
            <div
              className="flex flex-col items-center justify-center text-center p-8 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-[#0b1222]/60 space-y-3"
              style={isFullscreen ? { height: '100%' } : { height: `${inlineHeight}px` }}
            >
              <Expand className="w-7 h-7 text-slate-400" />
              <div className="space-y-1 max-w-md">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {timeframe} Timeframe Unavailable
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {unsupportedMessage} TradeVerse does not fabricate historical multi-year data.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTimeframe('1Y')}
                  className="px-3.5 py-1.5 rounded-lg bg-[#00B386] text-white text-xs font-semibold"
                >
                  View 1Y Chart
                </button>
                <button
                  type="button"
                  onClick={() => setTimeframe('1D')}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                >
                  View 1D Chart
                </button>
              </div>
            </div>
          ) : errorMessage && candles.length === 0 ? (
            <div
              className="flex flex-col items-center justify-center text-center p-6 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/50 dark:bg-amber-500/10 space-y-2.5"
              style={isFullscreen ? { height: '100%' } : { height: `${inlineHeight}px` }}
            >
              <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">
                {errorMessage}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={retryCandles}
                  className="px-3.5 py-1.5 rounded-lg bg-[#00B386] text-white text-xs font-semibold"
                >
                  Retry ({timeframe})
                </button>
                {errorType !== 'NOT_FOUND' && timeframe !== '1D' && (
                  <button
                    type="button"
                    onClick={() => setTimeframe('1D')}
                    className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                  >
                    Switch to 1D
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className={`relative ${isFullscreen ? 'flex-1 min-h-0' : ''}`}>
              {errorMessage && candles.length > 0 && (
                <div className="mb-2 px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 flex items-center justify-between gap-2 text-[11px] text-amber-800 dark:text-amber-300">
                  <span>{errorMessage} Displaying cached candles.</span>
                  <button
                    type="button"
                    onClick={retryCandles}
                    className="font-bold underline shrink-0"
                  >
                    Retry
                  </button>
                </div>
              )}
              {candlesLoading && candles.length === 0 && (
                <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/70 dark:bg-[#070c18]/70 text-xs font-medium text-slate-500">
                  Loading {timeframe} market candles...
                </div>
              )}
              <CandlestickChart
                candles={candles}
                symbol={stock.symbol}
                timeframe={timeframe}
                chartType={chartType}
                isCurrency={!isIndex}
                height={inlineHeight}
                fillContainer={isFullscreen}
                showVolume={showVolume}
                showSMA={showSMA}
                drawings={drawings}
                levels={levels}
                activeTool={activeTool}
                selectedAnnotationId={selectedId}
                toolColor={toolColor}
                toolLabel={toolLabel}
                onSelectAnnotation={setSelectedId}
                onAddDrawing={addDrawing}
                onUpdateDrawing={updateDrawing}
                onAddLevel={addLevel}
                onUpdateLevel={updateLevel}
                onCompleteTool={() => setActiveTool('CURSOR')}
                onCrosshairChange={setCrosshair}
              />
            </div>
          )}
        </div>

        {/* COLLAPSIBLE INSPECTOR DRAWER (Edit/Add Levels & Drawings) */}
        {inspectorOpen && (
          <aside className="w-full max-h-[38vh] lg:max-h-none lg:w-72 xl:w-80 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0b1222] p-3.5 overflow-y-auto shrink-0 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Levels &amp; Drawings ({stock.symbol})
              </h3>
              <button
                type="button"
                onClick={() => setInspectorOpen(false)}
                className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white"
                aria-label="Close inspector"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {saveError && (
              <p className="text-[11px] text-rose-500 bg-rose-50 dark:bg-rose-500/10 p-2 rounded-lg">
                {saveError}
              </p>
            )}

            {/* Add Price Level by Exact ₹ Price */}
            <form
              onSubmit={handleAddManualLevel}
              className="p-3 rounded-xl bg-white dark:bg-[#111b30] border border-slate-200 dark:border-slate-800 space-y-2"
            >
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                Add Price Level (Analysis Only)
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  aria-label="Level type"
                  value={manualLevelType}
                  onChange={(e) => setManualLevelType(e.target.value)}
                  className="px-2 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-[#0b1222] border border-slate-200 dark:border-slate-700"
                >
                  {Object.entries(LEVEL_PRESETS).map(([key, info]) => (
                    <option key={key} value={key}>
                      {info.label}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="0.05"
                  min="0.05"
                  value={manualLevelPrice}
                  onChange={(e) => setManualLevelPrice(e.target.value)}
                  placeholder={`${isIndex ? '' : '₹ '}${exchangePrice}`}
                  aria-label="Level value"
                  className="px-2 py-1.5 rounded-lg text-xs font-mono-num bg-slate-50 dark:bg-[#0b1222] border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  maxLength={32}
                  value={manualLevelLabel}
                  onChange={(e) => setManualLevelLabel(e.target.value)}
                  placeholder="Custom label..."
                  aria-label="Custom level label"
                  className="flex-1 px-2 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-[#0b1222] border border-slate-200 dark:border-slate-700"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1.5 rounded-lg bg-[#00B386] text-white text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
            </form>

            {/* Selected Drawing / Level Editor */}
            {(selectedDrawing || selectedLevel) && (
              <div className="p-3 rounded-xl bg-emerald-50/60 dark:bg-emerald-500/10 border border-[#00B386]/35 space-y-2">
                <p className="text-[11px] font-bold uppercase text-[#00B386]">
                  Edit Selected {selectedLevel ? selectedLevel.levelType : selectedDrawing.tool}
                </p>

                {selectedLevel && (
                  <div className="space-y-1.5">
                    <label className="block text-[11px] text-slate-600 dark:text-slate-300">
                      Price (₹)
                      <input
                        type="number"
                        step="0.05"
                        min="0.05"
                        value={selectedLevel.price}
                        onChange={(e) => {
                          const p = Number(e.target.value);
                          if (Number.isFinite(p) && p > 0) {
                            updateLevel({ ...selectedLevel, price: Number(p.toFixed(2)) });
                          }
                        }}
                        className="mt-0.5 w-full px-2 py-1 rounded-md text-xs font-mono-num bg-white dark:bg-[#0b1222] border border-slate-200 dark:border-slate-700"
                      />
                    </label>
                  </div>
                )}

                {selectedDrawing && selectedDrawing.tool === 'HLINE' && selectedDrawing.points?.[0] && (
                  <label className="block text-[11px] text-slate-600 dark:text-slate-300">
                    Price (₹)
                    <input
                      type="number"
                      step="0.05"
                      min="0.05"
                      value={selectedDrawing.points[0].price}
                      onChange={(e) => {
                        const p = Number(e.target.value);
                        if (Number.isFinite(p) && p > 0) {
                          updateDrawing({
                            ...selectedDrawing,
                            points: [{ ...selectedDrawing.points[0], price: Number(p.toFixed(2)) }],
                          });
                        }
                      }}
                      className="mt-0.5 w-full px-2 py-1 rounded-md text-xs font-mono-num bg-white dark:bg-[#0b1222] border border-slate-200 dark:border-slate-700"
                    />
                  </label>
                )}

                <label className="block text-[11px] text-slate-600 dark:text-slate-300">
                  Label
                  <input
                    type="text"
                    maxLength={32}
                    value={(selectedLevel || selectedDrawing).label || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (selectedLevel) {
                        updateLevel({ ...selectedLevel, label: val });
                      } else {
                        updateDrawing({ ...selectedDrawing, label: val });
                      }
                    }}
                    className="mt-0.5 w-full px-2 py-1 rounded-md text-xs bg-white dark:bg-[#0b1222] border border-slate-200 dark:border-slate-700"
                  />
                </label>

                <div className="flex items-center justify-between pt-1">
                  <div className="flex items-center gap-1">
                    {DRAWING_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => {
                          if (selectedLevel) {
                            updateLevel({ ...selectedLevel, color: hex });
                          } else {
                            updateDrawing({ ...selectedDrawing, color: hex });
                          }
                        }}
                        className="h-4 w-4 rounded-full border border-white flex items-center justify-center"
                        style={{ backgroundColor: hex }}
                      >
                        {(selectedLevel || selectedDrawing).color === hex && (
                          <Check className="w-2.5 h-2.5 text-white" />
                        )}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteItem((selectedLevel || selectedDrawing).id)}
                    className="text-[11px] font-semibold text-rose-500 hover:underline"
                  >
                    Remove
                  </button>
                </div>
              </div>
            )}

            {/* Saved Levels & Drawings List */}
            <div className="space-y-1.5">
              {totalAnnotations === 0 ? (
                <p className="text-xs text-slate-500 text-center py-4">
                  No saved drawings or levels for {stock.symbol} yet.
                </p>
              ) : (
                <>
                  {levels.map((lvl) => (
                    <div
                      key={lvl.id}
                      onClick={() => setSelectedId(lvl.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') setSelectedId(lvl.id);
                      }}
                      className={`flex items-center justify-between px-2.5 py-2 rounded-lg text-xs cursor-pointer border transition-colors ${
                        selectedId === lvl.id
                          ? 'border-[#00B386] bg-white dark:bg-[#111b30]'
                          : 'border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-[#111b30]/70'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: lvl.color }}
                        />
                        <span className="font-semibold truncate">
                          {lvl.label || LEVEL_PRESETS[lvl.levelType]?.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono-num font-bold">{formatVal(lvl.price)}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteItem(lvl.id);
                          }}
                          aria-label={`Delete level ${lvl.label}`}
                          className="text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}

                  {drawings.map((d) => (
                    <div
                      key={d.id}
                      onClick={() => setSelectedId(d.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') setSelectedId(d.id);
                      }}
                      className={`flex items-center justify-between px-2.5 py-2 rounded-lg text-xs cursor-pointer border transition-colors ${
                        selectedId === d.id
                          ? 'border-[#00B386] bg-white dark:bg-[#111b30]'
                          : 'border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-[#111b30]/70'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: d.color }}
                        />
                        <span className="font-semibold truncate">
                          {d.label || d.tool}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono-num text-[11px] text-slate-500">
                          {d.points?.[0]?.price ? formatVal(d.points[0].price) : d.tool}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteItem(d.id);
                          }}
                          aria-label={`Delete drawing ${d.tool}`}
                          className="text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* BOTTOM BAR: Stock Info Strip (shown cleanly in Fullscreen or when requested) */}
      {(isFullscreen || showBottomStats) && (
        <div
          className={
            isFullscreen
              ? 'px-3 sm:px-5 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b1222] flex flex-wrap items-center justify-between gap-3 text-xs shrink-0'
              : 'pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs'
          }
        >
          <div className="flex flex-wrap items-center gap-4 text-slate-600 dark:text-slate-300 font-mono-num">
            <span>
              Open: <strong>{formatVal(stock.open)}</strong>
            </span>
            <span>
              Prev Close: <strong>{formatVal(stock.prevClose)}</strong>
            </span>
            <span className="text-[#00B386]">
              High: <strong>{formatVal(stock.high)}</strong>
            </span>
            <span className="text-rose-500">
              Low: <strong>{formatVal(stock.low)}</strong>
            </span>
            {!isIndex && (
              <span>
                Vol: <strong>{formatVolume(stock.volume)}</strong>
              </span>
            )}
            {stock.marketCap && (
              <span className="hidden sm:inline">
                MCap: <strong>{stock.marketCap}</strong>
              </span>
            )}
            {stock.peRatio && (
              <span className="hidden md:inline">
                P/E: <strong>{stock.peRatio}</strong>
              </span>
            )}
          </div>

          <span className="text-[11px] text-slate-400">
            {isIndex
              ? 'Simulated Benchmark Index Data • Not directly tradable'
              : 'Paper-trading visual analysis only • No auto-orders on levels'}
          </span>
        </div>
      )}
    </div>
  );

  return workspaceContent;
}
