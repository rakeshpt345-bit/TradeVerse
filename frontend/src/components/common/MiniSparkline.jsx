import { useMemo } from 'react';
import { generateCandlestickSeries } from '../../services/mockData';

export default function MiniSparkline({
  symbol = 'STOCK',
  price = 100,
  changePercent = 0,
  points,
  width = 84,
  height = 28,
  className = '',
}) {
  const isPositive = Number(changePercent) >= 0;
  const strokeColor = isPositive ? '#00B386' : '#EF4444';

  const pathData = useMemo(() => {
    let values = Array.isArray(points) && points.length >= 2 ? points : null;
    if (!values) {
      const candles = generateCandlestickSeries(symbol, '1D', Number(price) || 100);
      const slice = candles.slice(-18);
      values = slice.map((c) => c.close);
    }

    if (values.length < 2) return '';

    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const range = maxVal - minVal || 1;
    const padY = 3;
    const usableH = height - padY * 2;
    const stepX = width / (values.length - 1);

    return values
      .map((val, idx) => {
        const x = Number((idx * stepX).toFixed(1));
        const y = Number((padY + usableH - ((val - minVal) / range) * usableH).toFixed(1));
        return `${idx === 0 ? 'M' : 'L'}${x},${y}`;
      })
      .join(' ');
  }, [points, symbol, price, width, height]);

  if (!pathData) return null;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d={pathData}
        stroke={strokeColor}
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
