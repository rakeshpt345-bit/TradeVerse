import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
} from 'lightweight-charts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTheme } from '../../context/themeStore';
import { LEVEL_PRESETS } from '../../utils/chartAnnotationsHistory';
import { coordinateXToTime, formatChartDate, interpolateTimeToX } from '../../utils/chartCoords';
import { formatINR, formatNumber } from '../../utils/formatters';

function buildId(prefix) {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

const EMPTY_DRAFT_POINTS = [];

const TOOL_TO_LEVEL = {
  LEVEL_SUPPORT: 'SUPPORT',
  LEVEL_RESISTANCE: 'RESISTANCE',
  LEVEL_ENTRY: 'ENTRY',
  LEVEL_STOP_LOSS: 'STOP_LOSS',
  LEVEL_TARGET: 'TARGET',
};

function applyCandlesToSeries(mainSeries, volumeSeries, smaSeries, candles, chartType) {
  if (!mainSeries) return;
  if (!Array.isArray(candles) || candles.length === 0) {
    mainSeries.setData([]);
    volumeSeries?.setData([]);
    smaSeries?.setData([]);
    return;
  }

  if (chartType === 'CANDLE') {
    mainSeries.setData(
      candles.map((c) => ({
        time: c.time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }))
    );
  } else {
    mainSeries.setData(
      candles.map((c) => ({
        time: c.time,
        value: c.close,
      }))
    );
  }

  if (volumeSeries) {
    volumeSeries.setData(
      candles.map((c) => ({
        time: c.time,
        value: c.volume,
        color:
          c.close >= c.open
            ? 'rgba(0, 179, 134, 0.35)'
            : 'rgba(239, 68, 68, 0.35)',
      }))
    );
  }

  if (smaSeries) {
    if (candles.length >= 10) {
      const smaData = [];
      const period = 10;
      for (let i = period - 1; i < candles.length; i += 1) {
        let sum = 0;
        for (let j = 0; j < period; j += 1) {
          sum += candles[i - j].close;
        }
        smaData.push({
          time: candles[i].time,
          value: Number((sum / period).toFixed(2)),
        });
      }
      smaSeries.setData(smaData);
    } else {
      smaSeries.setData([]);
    }
  }
}

export default function CandlestickChart({
  candles = [],
  symbol = '',
  timeframe = '1D',
  chartType = 'CANDLE',
  isCurrency = true,
  height = 320,
  fillContainer = false,
  showVolume = true,
  showSMA = false,
  drawings = [],
  levels = [],
  activeTool = 'CURSOR',
  selectedAnnotationId = null,
  toolColor = '#00B386',
  toolLabel = '',
  onSelectAnnotation,
  onAddDrawing,
  onUpdateDrawing,
  onAddLevel,
  onUpdateLevel,
  onCompleteTool,
  onCrosshairChange,
}) {
  const containerRef = useRef(null);
  const svgRef = useRef(null);
  const chartRef = useRef(null);
  const mainSeriesRef = useRef(null);
  const volumeSeriesRef = useRef(null);
  const smaSeriesRef = useRef(null);
  const priceLinesRef = useRef([]);

  const candlesRef = useRef(candles);
  const drawingsRef = useRef(drawings);
  const levelsRef = useRef(levels);
  const activeToolRef = useRef(activeTool);
  const chartTypeRef = useRef(chartType);
  const fillContainerRef = useRef(fillContainer);
  const heightRef = useRef(height);
  const onCrosshairChangeRef = useRef(onCrosshairChange);
  const fitKeyRef = useRef('');
  const dragLatestRef = useRef(null);

  const { theme } = useTheme();
  const formatOverlayPrice = (val) => (isCurrency ? formatINR(val) : formatNumber(val, 2));
  const [plotBounds, setPlotBounds] = useState({ width: 0, height: 0 });
  const [overlayGeometry, setOverlayGeometry] = useState({
    drawingItems: [],
    levelItems: [],
    draft: null,
  });

  const draftKey = `${symbol}:${activeTool}`;
  const [draftState, setDraftState] = useState({
    key: draftKey,
    points: [],
    hover: null,
  });
  const [dragState, setDragState] = useState(null);

  const activeDraftPoints =
    draftState.key === draftKey ? draftState.points : EMPTY_DRAFT_POINTS;
  const activeHoverPoint = draftState.key === draftKey ? draftState.hover : null;
  const draftRef = useRef({ points: activeDraftPoints, hover: activeHoverPoint });

  useEffect(() => {
    candlesRef.current = candles;
    drawingsRef.current = drawings;
    levelsRef.current = levels;
    activeToolRef.current = activeTool;
    chartTypeRef.current = chartType;
    fillContainerRef.current = fillContainer;
    heightRef.current = height;
    onCrosshairChangeRef.current = onCrosshairChange;
    draftRef.current = { points: activeDraftPoints, hover: activeHoverPoint };
  }, [
    candles,
    drawings,
    levels,
    activeTool,
    chartType,
    fillContainer,
    height,
    onCrosshairChange,
    activeDraftPoints,
    activeHoverPoint,
  ]);

  const projectOverlay = useCallback(() => {
    const chart = chartRef.current;
    const series = mainSeriesRef.current;
    const container = containerRef.current;
    if (!chart || !series || !container) {
      setOverlayGeometry({ drawingItems: [], levelItems: [], draft: null });
      return;
    }

    const rect = container.getBoundingClientRect();
    const rightWidth = chart.priceScale('right')?.width?.() || 56;
    const timeHeight = chart.timeScale()?.height?.() || 26;
    const containerW = Math.floor(rect.width || container.clientWidth || 0);
    const containerH = fillContainerRef.current
      ? Math.floor(rect.height || container.clientHeight || 0)
      : heightRef.current;
    const w = Math.max(0, containerW - rightWidth);
    const h = Math.max(0, containerH - timeHeight);

    setPlotBounds((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));

    if (w <= 0 || h <= 0) {
      setOverlayGeometry({ drawingItems: [], levelItems: [], draft: null });
      return;
    }

    const ts = chart.timeScale();
    const curCandles = candlesRef.current;

    const drawingItems = drawingsRef.current
      .map((d) => {
        const pts = (d.points || []).map((p) => ({
          time: p.time,
          price: p.price,
          x: interpolateTimeToX(p.time, curCandles, ts),
          y: series.priceToCoordinate(p.price),
        }));
        return { ...d, screenPts: pts };
      })
      .filter((d) => d.screenPts.length >= 1);

    const levelItems = levelsRef.current
      .map((l) => ({
        ...l,
        y: series.priceToCoordinate(l.price),
      }))
      .filter((l) => typeof l.y === 'number' && Number.isFinite(l.y));

    let draft = null;
    const { points: dPts, hover: dHover } = draftRef.current;
    if (dPts.length === 1 && dHover) {
      const p0 = dPts[0];
      const x1 = interpolateTimeToX(p0.time, curCandles, ts);
      const y1 = series.priceToCoordinate(p0.price);
      const x2 = interpolateTimeToX(dHover.time, curCandles, ts);
      const y2 = series.priceToCoordinate(dHover.price);
      if (x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
        draft = { tool: activeToolRef.current, x1, y1, x2, y2 };
      }
    }

    setOverlayGeometry({ drawingItems, levelItems, draft });
  }, []);

  const syncChartDimensions = useCallback(
    ({ fit = false } = {}) => {
      const container = containerRef.current;
      const chart = chartRef.current;
      if (!container || !chart) return false;

      const rect = container.getBoundingClientRect();
      const nextW = Math.floor(rect.width || container.clientWidth || 0);
      const nextH = fillContainerRef.current
        ? Math.floor(rect.height || container.clientHeight || 0)
        : heightRef.current;

      if (nextW <= 0 || nextH <= 0) {
        return false;
      }

      chart.resize(nextW, nextH, true);
      if (fit && candlesRef.current?.length > 0) {
        chart.timeScale().fitContent();
      }
      requestAnimationFrame(projectOverlay);
      return true;
    },
    [projectOverlay]
  );

  // Initialize Lightweight Charts instance ONLY when series structure or color theme changes.
  // Toggling fullscreen or resizing container keeps the existing chart & attached data intact.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    const isDark = theme === 'dark';
    const rect = container.getBoundingClientRect();
    const initialW = Math.max(240, Math.floor(rect.width || container.clientWidth || 320));
    const initialH = fillContainerRef.current
      ? Math.max(240, Math.floor(rect.height || container.clientHeight || heightRef.current))
      : heightRef.current;

    const chart = createChart(container, {
      width: initialW,
      height: initialH,
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: isDark ? '#94a3b8' : '#475569',
        fontFamily: "'JetBrains Mono', 'Inter', sans-serif",
        fontSize: 11,
      },
      grid: {
        vertLines: {
          color: isDark ? 'rgba(148, 163, 184, 0.07)' : 'rgba(15, 23, 42, 0.05)',
        },
        horzLines: {
          color: isDark ? 'rgba(148, 163, 184, 0.07)' : 'rgba(15, 23, 42, 0.05)',
        },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: 'rgba(0, 179, 134, 0.45)',
          labelBackgroundColor: '#00B386',
        },
        horzLine: {
          color: 'rgba(0, 179, 134, 0.45)',
          labelBackgroundColor: '#00B386',
        },
      },
      rightPriceScale: {
        borderColor: isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.1)',
        scaleMargins: {
          top: 0.08,
          bottom: showVolume ? 0.24 : 0.08,
        },
      },
      timeScale: {
        borderColor: isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.1)',
        timeVisible: true,
        secondsVisible: false,
      },
      handleScroll: { mouseWheel: true, pressedMouseMove: true },
      handleScale: { mouseWheel: true, pinch: true },
    });

    let mainSeries;
    if (chartType === 'LINE') {
      mainSeries = chart.addSeries(LineSeries, {
        color: '#00B386',
        lineWidth: 2.2,
        priceLineVisible: true,
        lastValueVisible: true,
      });
    } else if (chartType === 'AREA') {
      mainSeries = chart.addSeries(AreaSeries, {
        lineColor: '#00B386',
        topColor: 'rgba(0, 179, 134, 0.28)',
        bottomColor: 'rgba(0, 179, 134, 0.02)',
        lineWidth: 2,
      });
    } else {
      mainSeries = chart.addSeries(CandlestickSeries, {
        upColor: '#00B386',
        downColor: '#EF4444',
        borderVisible: false,
        wickUpColor: '#00B386',
        wickDownColor: '#EF4444',
      });
    }

    let volumeSeries = null;
    if (showVolume) {
      volumeSeries = chart.addSeries(HistogramSeries, {
        priceFormat: { type: 'volume' },
        priceScaleId: '',
      });
      volumeSeries.priceScale().applyOptions({
        scaleMargins: {
          top: 0.78,
          bottom: 0,
        },
      });
    }

    let smaSeries = null;
    if (showSMA) {
      smaSeries = chart.addSeries(LineSeries, {
        color: '#3B82F6',
        lineWidth: 1.8,
        priceLineVisible: false,
        lastValueVisible: false,
      });
    }

    chartRef.current = chart;
    mainSeriesRef.current = mainSeries;
    volumeSeriesRef.current = volumeSeries;
    smaSeriesRef.current = smaSeries;
    priceLinesRef.current = [];
    fitKeyRef.current = '';

    // Populate any already-loaded candles immediately on new chart creation
    if (candlesRef.current?.length > 0) {
      applyCandlesToSeries(mainSeries, volumeSeries, smaSeries, candlesRef.current, chartType);
      chart.timeScale().fitContent();
    }

    const handleLogicalRange = () => {
      requestAnimationFrame(projectOverlay);
    };

    const handleCrosshairMove = (param) => {
      const cb = onCrosshairChangeRef.current;
      if (!cb) return;
      if (!param?.point || !param.time) {
        cb(null);
        return;
      }
      const seriesValue = param.seriesData?.get(mainSeries);
      const candleMatch = candlesRef.current.find((c) => c.time === param.time);
      const price =
        seriesValue?.close ??
        seriesValue?.value ??
        mainSeries.coordinateToPrice(param.point.y);
      cb({
        time: typeof param.time === 'number' ? param.time : candleMatch?.time,
        price: typeof price === 'number' ? Number(price.toFixed(2)) : null,
        open: candleMatch?.open,
        high: candleMatch?.high,
        low: candleMatch?.low,
        close: candleMatch?.close,
        volume: candleMatch?.volume,
      });
    };

    chart.timeScale().subscribeVisibleLogicalRangeChange(handleLogicalRange);
    chart.subscribeCrosshairMove(handleCrosshairMove);

    const resizeObserver = new ResizeObserver(() => {
      syncChartDimensions({ fit: false });
    });
    resizeObserver.observe(container);

    const handleWindowResize = () => {
      syncChartDimensions({ fit: false });
    };
    window.addEventListener('resize', handleWindowResize);

    const raf = requestAnimationFrame(() => syncChartDimensions({ fit: true }));

    return () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      window.removeEventListener('resize', handleWindowResize);
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(handleLogicalRange);
      chart.unsubscribeCrosshairMove(handleCrosshairMove);
      chart.remove();
      chartRef.current = null;
      mainSeriesRef.current = null;
      volumeSeriesRef.current = null;
      smaSeriesRef.current = null;
      priceLinesRef.current = [];
    };
  }, [chartType, showVolume, showSMA, theme, projectOverlay, syncChartDimensions]);

  // Synchronize container resize cleanly on fullscreen toggle or inline height updates
  useEffect(() => {
    fillContainerRef.current = fillContainer;
    heightRef.current = height;

    let raf1 = 0;
    let raf2 = 0;
    let timer = null;

    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        syncChartDimensions({ fit: true });
      });
    });

    // Fallback check after layout transitions settle
    timer = setTimeout(() => {
      syncChartDimensions({ fit: true });
    }, 80);

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      if (timer) clearTimeout(timer);
    };
  }, [fillContainer, height, syncChartDimensions]);

  // Populate or update market candle data cleanly without wiping zoom during live ticks
  useEffect(() => {
    const chart = chartRef.current;
    const mainSeries = mainSeriesRef.current;
    if (!chart || !mainSeries) return undefined;

    applyCandlesToSeries(
      mainSeries,
      volumeSeriesRef.current,
      smaSeriesRef.current,
      candles,
      chartType
    );

    if (candles && candles.length > 0) {
      const nextFitKey = `${symbol}:${timeframe}:${chartType}`;
      if (fitKeyRef.current !== nextFitKey) {
        chart.timeScale().fitContent();
        fitKeyRef.current = nextFitKey;
      }
    }

    const raf = requestAnimationFrame(projectOverlay);
    return () => cancelAnimationFrame(raf);
  }, [candles, chartType, showVolume, showSMA, theme, symbol, timeframe, projectOverlay]);

  // Re-project SVG drawings/levels cleanly whenever annotations or draft state updates
  useEffect(() => {
    const raf = requestAnimationFrame(projectOverlay);
    return () => cancelAnimationFrame(raf);
  }, [drawings, levels, draftState, draftKey, activeTool, projectOverlay]);

  // Render native Lightweight Charts Y-axis price lines for Horizontal Lines & Levels
  useEffect(() => {
    const mainSeries = mainSeriesRef.current;
    if (!mainSeries) return;

    for (const line of priceLinesRef.current) {
      try {
        mainSeries.removePriceLine(line);
      } catch {
        // Ignore already removed price lines
      }
    }
    priceLinesRef.current = [];

    for (const d of drawings) {
      if (d.tool === 'HLINE' && d.points?.[0]?.price) {
        const created = mainSeries.createPriceLine({
          price: d.points[0].price,
          color: d.color || '#00B386',
          lineWidth: d.id === selectedAnnotationId ? 2 : 1.5,
          lineStyle: LineStyle.Solid,
          axisLabelVisible: true,
          title: d.label || 'H-Line',
        });
        priceLinesRef.current.push(created);
      }
    }

    for (const lvl of levels) {
      if (!lvl.price) continue;
      const preset = LEVEL_PRESETS[lvl.levelType] || LEVEL_PRESETS.SUPPORT;
      const created = mainSeries.createPriceLine({
        price: lvl.price,
        color: lvl.color || preset.color,
        lineWidth: lvl.id === selectedAnnotationId ? 2 : 1.5,
        lineStyle:
          lvl.levelType === 'STOP_LOSS' || lvl.levelType === 'TARGET'
            ? LineStyle.Dashed
            : LineStyle.Dotted,
        axisLabelVisible: true,
        title: lvl.label || preset.label,
      });
      priceLinesRef.current.push(created);
    }
  }, [drawings, levels, selectedAnnotationId, chartType, showVolume, showSMA, theme]);

  const toChartCoords = useCallback((clientX, clientY) => {
    const svg = svgRef.current;
    const chart = chartRef.current;
    const series = mainSeriesRef.current;
    if (!svg || !chart || !series) return null;

    const rect = svg.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, clientY - rect.top));

    const rawPrice = series.coordinateToPrice(y);
    const price =
      typeof rawPrice === 'number' && Number.isFinite(rawPrice)
        ? Math.max(0.05, Number(rawPrice.toFixed(2)))
        : null;
    const time = coordinateXToTime(x, candlesRef.current, chart.timeScale());

    if (price === null || time === null) return null;
    return { time, price, x, y };
  }, []);

  const handleOverlayPointerDown = (e) => {
    if (activeTool === 'CURSOR') return;
    if (e.button !== 0) return;
    e.stopPropagation();

    const pt = toChartCoords(e.clientX, e.clientY);
    if (!pt) return;

    const levelType = TOOL_TO_LEVEL[activeTool];
    if (levelType) {
      const preset = LEVEL_PRESETS[levelType];
      onAddLevel?.({
        id: buildId('lvl'),
        levelType,
        price: pt.price,
        color: preset.color,
        label: toolLabel.trim() || preset.label,
      });
      onCompleteTool?.();
      return;
    }

    if (activeTool === 'HLINE' || activeTool === 'VLINE') {
      onAddDrawing?.({
        id: buildId('drw'),
        tool: activeTool,
        points: [{ time: pt.time, price: pt.price }],
        color: toolColor,
        label: toolLabel.trim(),
        lineWidth: 2,
        timeframe,
      });
      onCompleteTool?.();
      return;
    }

    if (activeTool === 'HRAY') {
      onAddDrawing?.({
        id: buildId('drw'),
        tool: 'HRAY',
        points: [{ time: pt.time, price: pt.price }],
        color: toolColor,
        label: toolLabel.trim() || 'Ray',
        lineWidth: 2,
        timeframe,
      });
      onCompleteTool?.();
      return;
    }

    if (activeDraftPoints.length === 0) {
      setDraftState({ key: draftKey, points: [pt], hover: pt });
    } else {
      const start = activeDraftPoints[0];
      onAddDrawing?.({
        id: buildId('drw'),
        tool: activeTool,
        points: [
          { time: start.time, price: start.price },
          { time: pt.time, price: pt.price },
        ],
        color: toolColor,
        label: toolLabel.trim(),
        lineWidth: 2,
        timeframe,
      });
      setDraftState({ key: draftKey, points: [], hover: null });
      onCompleteTool?.();
    }
  };

  const handleOverlayPointerMove = (e) => {
    if (dragState) {
      const pt = toChartCoords(e.clientX, e.clientY);
      if (!pt) return;

      if (dragState.kind === 'level') {
        const nextLvl = {
          ...dragState.original,
          price: pt.price,
        };
        dragLatestRef.current = nextLvl;
        onUpdateLevel?.(nextLvl, { recordHistory: false });
        return;
      }

      if (dragState.kind === 'drawing') {
        const { original, mode, originPt } = dragState;
        const pts = original.points || [];
        let nextPts = pts;

        if (mode === 'p0' && pts[0]) {
          nextPts = [...pts];
          nextPts[0] = { time: pt.time, price: pt.price };
        } else if (mode === 'p1' && pts[1]) {
          nextPts = [...pts];
          nextPts[1] = { time: pt.time, price: pt.price };
        } else if (mode === 'move') {
          const deltaPrice = pt.price - originPt.price;
          const deltaTime = pt.time - originPt.time;
          nextPts = pts.map((p) => ({
            time: Math.round(p.time + deltaTime),
            price: Math.max(0.05, Number((p.price + deltaPrice).toFixed(2))),
          }));
        }

        const nextDrawing = { ...original, points: nextPts };
        dragLatestRef.current = nextDrawing;
        onUpdateDrawing?.(nextDrawing, { recordHistory: false });
      }
      return;
    }

    if (activeDraftPoints.length === 1) {
      const pt = toChartCoords(e.clientX, e.clientY);
      if (pt) {
        setDraftState((prev) => ({ key: draftKey, points: prev.points, hover: pt }));
      }
    }
  };

  const handleOverlayPointerUp = (e) => {
    if (dragState) {
      chartRef.current?.applyOptions({ handleScroll: { pressedMouseMove: true } });
      if (dragLatestRef.current) {
        if (dragState.kind === 'drawing') {
          onUpdateDrawing?.(dragLatestRef.current, {
            recordHistory: true,
            previousItem: dragState.original,
          });
        } else if (dragState.kind === 'level') {
          onUpdateLevel?.(dragLatestRef.current, {
            recordHistory: true,
            previousItem: dragState.original,
          });
        }
      }
      dragLatestRef.current = null;
      setDragState(null);
      return;
    }

    if (
      activeDraftPoints.length === 1 &&
      (activeTool === 'TRENDLINE' || activeTool === 'RECTANGLE')
    ) {
      const pt = toChartCoords(e.clientX, e.clientY);
      if (pt) {
        const start = activeDraftPoints[0];
        const dist = Math.hypot(pt.x - start.x, pt.y - start.y);
        if (dist > 14) {
          onAddDrawing?.({
            id: buildId('drw'),
            tool: activeTool,
            points: [
              { time: start.time, price: start.price },
              { time: pt.time, price: pt.price },
            ],
            color: toolColor,
            label: toolLabel.trim(),
            lineWidth: 2,
            timeframe,
          });
          setDraftState({ key: draftKey, points: [], hover: null });
          onCompleteTool?.();
        }
      }
    }
  };

  const startDrag = (e, kind, item, mode) => {
    if (activeTool !== 'CURSOR') return;
    e.stopPropagation();
    const originPt = toChartCoords(e.clientX, e.clientY);
    if (!originPt) return;

    onSelectAnnotation?.(item.id);
    chartRef.current?.applyOptions({ handleScroll: { pressedMouseMove: false } });
    setDragState({ kind, original: item, mode, originPt });
  };

  const { drawingItems, levelItems, draft } = overlayGeometry;
  const isDrawingMode = activeTool !== 'CURSOR';

  return (
    <div
      className={`relative w-full overflow-hidden select-none ${fillContainer ? 'h-full' : ''}`}
      style={fillContainer ? { minHeight: '280px' } : { height: `${height}px` }}
    >
      <div
        ref={containerRef}
        className="w-full h-full"
        aria-label="Interactive stock chart canvas"
      />

      {plotBounds.width > 0 && plotBounds.height > 0 && (
        <svg
          ref={svgRef}
          width={plotBounds.width}
          height={plotBounds.height}
          onPointerDown={handleOverlayPointerDown}
          onPointerMove={handleOverlayPointerMove}
          onPointerUp={handleOverlayPointerUp}
          className={`absolute top-0 left-0 z-10 overflow-hidden ${
            isDrawingMode || dragState ? 'pointer-events-auto cursor-crosshair' : 'pointer-events-none'
          }`}
        >
          {levelItems.map((lvl) => {
            const preset = LEVEL_PRESETS[lvl.levelType] || LEVEL_PRESETS.SUPPORT;
            const color = lvl.color || preset.color;
            const isSelected = selectedAnnotationId === lvl.id;
            const text = `${lvl.label || preset.label} • ${formatOverlayPrice(lvl.price)}`;

            return (
              <g
                key={lvl.id}
                className="pointer-events-auto cursor-ns-resize"
                onPointerDown={(e) => startDrag(e, 'level', lvl, 'move')}
              >
                <line
                  x1={0}
                  y1={lvl.y}
                  x2={plotBounds.width}
                  y2={lvl.y}
                  stroke="transparent"
                  strokeWidth={12}
                />
                {isSelected && (
                  <line
                    x1={0}
                    y1={lvl.y}
                    x2={plotBounds.width}
                    y2={lvl.y}
                    stroke={color}
                    strokeOpacity={0.35}
                    strokeWidth={6}
                  />
                )}
                <g transform={`translate(10, ${Math.max(12, lvl.y - 22)})`}>
                  <rect
                    x={0}
                    y={0}
                    width={Math.min(240, text.length * 6.5 + 16)}
                    height={19}
                    rx={5}
                    fill={color}
                    fillOpacity={isSelected ? 1 : 0.9}
                  />
                  <text
                    x={8}
                    y={13}
                    fill="#ffffff"
                    fontSize="10"
                    fontWeight="600"
                    fontFamily="'Inter', sans-serif"
                  >
                    {text}
                  </text>
                </g>
              </g>
            );
          })}

          {drawingItems.map((d) => {
            const isSelected = selectedAnnotationId === d.id;
            const color = d.color || '#00B386';
            const [p0, p1] = d.screenPts;

            if (d.tool === 'HLINE' && typeof p0?.y === 'number') {
              const badgeText = `${d.label ? `${d.label} • ` : ''}${formatOverlayPrice(p0.price)}`;
              return (
                <g
                  key={d.id}
                  className="pointer-events-auto cursor-ns-resize"
                  onPointerDown={(e) => startDrag(e, 'drawing', d, 'move')}
                >
                  <line
                    x1={0}
                    y1={p0.y}
                    x2={plotBounds.width}
                    y2={p0.y}
                    stroke="transparent"
                    strokeWidth={12}
                  />
                  {isSelected && (
                    <line
                      x1={0}
                      y1={p0.y}
                      x2={plotBounds.width}
                      y2={p0.y}
                      stroke={color}
                      strokeOpacity={0.35}
                      strokeWidth={6}
                    />
                  )}
                  <g transform={`translate(10, ${Math.max(12, p0.y - 22)})`}>
                    <rect
                      x={0}
                      y={0}
                      width={Math.min(220, badgeText.length * 6.4 + 16)}
                      height={18}
                      rx={5}
                      fill={color}
                    />
                    <text x={8} y={12.5} fill="#ffffff" fontSize="10" fontWeight="600">
                      {badgeText}
                    </text>
                  </g>
                </g>
              );
            }

            if (d.tool === 'HRAY' && typeof p0?.x === 'number' && typeof p0?.y === 'number') {
              const rayLabel = `${d.label ? `${d.label} • ` : ''}${formatOverlayPrice(p0.price)}`;
              return (
                <g key={d.id} className="pointer-events-auto">
                  <line
                    x1={p0.x}
                    y1={p0.y}
                    x2={plotBounds.width}
                    y2={p0.y}
                    stroke="transparent"
                    strokeWidth={14}
                    className="cursor-move"
                    onPointerDown={(e) => startDrag(e, 'drawing', d, 'move')}
                  />
                  <line
                    x1={p0.x}
                    y1={p0.y}
                    x2={plotBounds.width}
                    y2={p0.y}
                    stroke={color}
                    strokeWidth={isSelected ? 3 : d.lineWidth || 2}
                    strokeDasharray="6 3"
                  />
                  <circle
                    cx={p0.x}
                    cy={p0.y}
                    r={isSelected ? 5.5 : 4}
                    fill="#ffffff"
                    stroke={color}
                    strokeWidth={2}
                    className="cursor-grab"
                    onPointerDown={(e) => startDrag(e, 'drawing', d, 'p0')}
                  />
                  <g
                    transform={`translate(${Math.min(
                      plotBounds.width - 140,
                      Math.max(8, p0.x + 8)
                    )}, ${Math.max(8, p0.y - 22)})`}
                  >
                    <rect
                      x={0}
                      y={0}
                      width={Math.min(200, rayLabel.length * 6.4 + 14)}
                      height={18}
                      rx={5}
                      fill={color}
                    />
                    <text x={7} y={12.5} fill="#ffffff" fontSize="10" fontWeight="600">
                      {rayLabel}
                    </text>
                  </g>
                </g>
              );
            }

            if (d.tool === 'VLINE' && typeof p0?.x === 'number') {
              const vLabel = d.label || formatChartDate(p0.time);
              return (
                <g
                  key={d.id}
                  className="pointer-events-auto cursor-ew-resize"
                  onPointerDown={(e) => startDrag(e, 'drawing', d, 'move')}
                >
                  <line
                    x1={p0.x}
                    y1={0}
                    x2={p0.x}
                    y2={plotBounds.height}
                    stroke="transparent"
                    strokeWidth={14}
                  />
                  <line
                    x1={p0.x}
                    y1={0}
                    x2={p0.x}
                    y2={plotBounds.height}
                    stroke={color}
                    strokeWidth={isSelected ? 3 : d.lineWidth || 2}
                    strokeDasharray="5 4"
                  />
                  <g
                    transform={`translate(${Math.min(
                      plotBounds.width - 130,
                      Math.max(4, p0.x + 6)
                    )}, 10)`}
                  >
                    <rect
                      x={0}
                      y={0}
                      width={Math.min(180, vLabel.length * 6 + 14)}
                      height={18}
                      rx={5}
                      fill={color}
                    />
                    <text x={7} y={12.5} fill="#ffffff" fontSize="10" fontWeight="600">
                      {vLabel}
                    </text>
                  </g>
                </g>
              );
            }

            if (
              d.tool === 'TRENDLINE' &&
              typeof p0?.x === 'number' &&
              typeof p0?.y === 'number' &&
              typeof p1?.x === 'number' &&
              typeof p1?.y === 'number'
            ) {
              const midX = (p0.x + p1.x) / 2;
              const midY = (p0.y + p1.y) / 2;
              return (
                <g key={d.id} className="pointer-events-auto">
                  <line
                    x1={p0.x}
                    y1={p0.y}
                    x2={p1.x}
                    y2={p1.y}
                    stroke="transparent"
                    strokeWidth={14}
                    className="cursor-move"
                    onPointerDown={(e) => startDrag(e, 'drawing', d, 'move')}
                  />
                  <line
                    x1={p0.x}
                    y1={p0.y}
                    x2={p1.x}
                    y2={p1.y}
                    stroke={color}
                    strokeWidth={isSelected ? 3 : d.lineWidth || 2}
                    strokeLinecap="round"
                  />
                  {d.label && (
                    <text
                      x={midX}
                      y={midY - 8}
                      textAnchor="middle"
                      fill={color}
                      fontSize="11"
                      fontWeight="700"
                    >
                      {d.label}
                    </text>
                  )}
                  <circle
                    cx={p0.x}
                    cy={p0.y}
                    r={isSelected ? 6 : 4.5}
                    fill="#ffffff"
                    stroke={color}
                    strokeWidth={2}
                    className="cursor-grab"
                    onPointerDown={(e) => startDrag(e, 'drawing', d, 'p0')}
                  />
                  <circle
                    cx={p1.x}
                    cy={p1.y}
                    r={isSelected ? 6 : 4.5}
                    fill="#ffffff"
                    stroke={color}
                    strokeWidth={2}
                    className="cursor-grab"
                    onPointerDown={(e) => startDrag(e, 'drawing', d, 'p1')}
                  />
                </g>
              );
            }

            if (
              d.tool === 'RECTANGLE' &&
              typeof p0?.x === 'number' &&
              typeof p0?.y === 'number' &&
              typeof p1?.x === 'number' &&
              typeof p1?.y === 'number'
            ) {
              const rx = Math.min(p0.x, p1.x);
              const ry = Math.min(p0.y, p1.y);
              const rw = Math.max(4, Math.abs(p1.x - p0.x));
              const rh = Math.max(4, Math.abs(p1.y - p0.y));
              return (
                <g key={d.id} className="pointer-events-auto">
                  <rect
                    x={rx}
                    y={ry}
                    width={rw}
                    height={rh}
                    fill={color}
                    fillOpacity={isSelected ? 0.2 : 0.12}
                    stroke={color}
                    strokeWidth={isSelected ? 2.5 : 1.5}
                    className="cursor-move"
                    onPointerDown={(e) => startDrag(e, 'drawing', d, 'move')}
                  />
                  {d.label && (
                    <text x={rx + 6} y={ry + 14} fill={color} fontSize="11" fontWeight="700">
                      {d.label}
                    </text>
                  )}
                  <circle
                    cx={p0.x}
                    cy={p0.y}
                    r={isSelected ? 5.5 : 4}
                    fill="#ffffff"
                    stroke={color}
                    strokeWidth={2}
                    className="cursor-nwse-resize"
                    onPointerDown={(e) => startDrag(e, 'drawing', d, 'p0')}
                  />
                  <circle
                    cx={p1.x}
                    cy={p1.y}
                    r={isSelected ? 5.5 : 4}
                    fill="#ffffff"
                    stroke={color}
                    strokeWidth={2}
                    className="cursor-nwse-resize"
                    onPointerDown={(e) => startDrag(e, 'drawing', d, 'p1')}
                  />
                </g>
              );
            }

            return null;
          })}

          {draft && draft.tool === 'TRENDLINE' && (
            <line
              x1={draft.x1}
              y1={draft.y1}
              x2={draft.x2}
              y2={draft.y2}
              stroke={toolColor}
              strokeWidth={2}
              strokeDasharray="4 4"
            />
          )}
          {draft && draft.tool === 'RECTANGLE' && (
            <rect
              x={Math.min(draft.x1, draft.x2)}
              y={Math.min(draft.y1, draft.y2)}
              width={Math.max(2, Math.abs(draft.x2 - draft.x1))}
              height={Math.max(2, Math.abs(draft.y2 - draft.y1))}
              fill={toolColor}
              fillOpacity={0.14}
              stroke={toolColor}
              strokeWidth={1.8}
              strokeDasharray="4 4"
            />
          )}
        </svg>
      )}
    </div>
  );
}
