import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  createChart,
} from 'lightweight-charts';
import { useEffect, useRef } from 'react';
import { useTheme } from '../../context/themeStore';

export default function CandlestickChart({
  candles = [],
  height = 310,
  showVolume = true,
  showSMA = false,
}) {
  const containerRef = useRef(null);
  const { theme } = useTheme();

  useEffect(() => {
    const container = containerRef.current;
    if (!container || candles.length === 0) return undefined;

    const isDark = theme === 'dark';

    const chart = createChart(container, {
      width: container.clientWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: isDark ? '#94a3b8' : '#475569',
        fontFamily: "'JetBrains Mono', 'Inter', sans-serif",
        fontSize: 11,
      },
      grid: {
        vertLines: {
          color: isDark ? 'rgba(148, 163, 184, 0.07)' : 'rgba(15, 23, 42, 0.06)',
        },
        horzLines: {
          color: isDark ? 'rgba(148, 163, 184, 0.07)' : 'rgba(15, 23, 42, 0.06)',
        },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: isDark ? 'rgba(16, 185, 129, 0.4)' : 'rgba(16, 185, 129, 0.5)',
          labelBackgroundColor: '#10b981',
        },
        horzLine: {
          color: isDark ? 'rgba(16, 185, 129, 0.4)' : 'rgba(16, 185, 129, 0.5)',
          labelBackgroundColor: '#10b981',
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

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#10b981',
      downColor: '#ef4444',
      borderVisible: false,
      wickUpColor: '#10b981',
      wickDownColor: '#ef4444',
    });

    candleSeries.setData(
      candles.map((c) => ({
        time: c.time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }))
    );

    if (showVolume) {
      const volumeSeries = chart.addSeries(HistogramSeries, {
        priceFormat: { type: 'volume' },
        priceScaleId: '',
      });
      volumeSeries.priceScale().applyOptions({
        scaleMargins: {
          top: 0.78,
          bottom: 0,
        },
      });
      volumeSeries.setData(
        candles.map((c) => ({
          time: c.time,
          value: c.volume,
          color:
            c.close >= c.open
              ? 'rgba(16, 185, 129, 0.38)'
              : 'rgba(239, 68, 68, 0.38)',
        }))
      );
    }

    if (showSMA && candles.length >= 10) {
      const smaSeries = chart.addSeries(LineSeries, {
        color: '#38bdf8',
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: false,
      });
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
    }

    chart.timeScale().fitContent();

    const resizeObserver = new ResizeObserver((entries) => {
      if (!entries[0]) return;
      const { width } = entries[0].contentRect;
      if (width > 0) {
        chart.applyOptions({ width });
      }
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      chart.remove();
    };
  }, [candles, height, showVolume, showSMA, theme]);

  return (
    <div
      ref={containerRef}
      className="w-full overflow-hidden"
      style={{ height: `${height}px` }}
      aria-label="Interactive stock candlestick chart"
    />
  );
}
