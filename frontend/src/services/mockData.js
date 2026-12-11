import { CHART_TIMEFRAMES, INITIAL_VIRTUAL_BALANCE } from '../utils/constants.js';

export const MOCK_INDICES = [
  {
    id: 'SENSEX',
    name: 'SENSEX',
    exchange: 'BSE',
    value: 82640.17,
    change: 724.09,
    changePercent: 0.88,
    open: 82010.45,
    high: 82790.30,
    low: 81945.10,
    prevClose: 81916.08,
    sparkline: [
      81916, 81980, 82040, 82010, 82120, 82195, 82160, 82245, 82310, 82280,
      82390, 82440, 82410, 82530, 82585, 82640.17,
    ],
  },
  {
    id: 'NIFTY50',
    name: 'NIFTY 50',
    exchange: 'NSE',
    value: 25296.40,
    change: 209.15,
    changePercent: 0.83,
    open: 25115.20,
    high: 25340.80,
    low: 25095.60,
    prevClose: 25087.25,
    sparkline: [
      25087, 25105, 25130, 25118, 25165, 25180, 25152, 25195, 25220, 25205,
      25240, 25265, 25250, 25285, 25270, 25296.4,
    ],
  },
  {
    id: 'BANKNIFTY',
    name: 'NIFTY BANK',
    exchange: 'NSE',
    value: 53420.85,
    change: 348.6,
    changePercent: 0.66,
    open: 53110.0,
    high: 53512.4,
    low: 53042.15,
    prevClose: 53072.25,
    sparkline: [
      53072, 53110, 53145, 53120, 53190, 53230, 53205, 53265, 53310, 53285,
      53340, 53375, 53360, 53395, 53410, 53420.85,
    ],
  },
];

export const MOCK_STOCKS = [
  {
    symbol: 'RELIANCE',
    name: 'Reliance Industries Limited',
    sector: 'Oil & Gas',
    exchanges: ['NSE', 'BSE'],
    defaultExchange: 'NSE',
    price: 1548.75,
    change: 24.20,
    changePercent: 1.59,
    open: 1528.00,
    high: 1559.40,
    low: 1522.10,
    prevClose: 1524.55,
    volume: 8425610,
    marketCap: '₹20.94 L Cr',
    peRatio: 28.4,
    badgeBg: '#f59e0b',
    shortCode: 'RIL',
  },
  {
    symbol: 'TCS',
    name: 'Tata Consultancy Services Ltd',
    sector: 'IT Services',
    exchanges: ['NSE', 'BSE'],
    defaultExchange: 'NSE',
    price: 3258.20,
    change: 46.80,
    changePercent: 1.46,
    open: 3218.00,
    high: 3272.50,
    low: 3209.40,
    prevClose: 3211.40,
    volume: 2148920,
    marketCap: '₹11.79 L Cr',
    peRatio: 29.1,
    badgeBg: '#3b82f6',
    shortCode: 'TCS',
  },
  {
    symbol: 'INFY',
    name: 'Infosys Limited',
    sector: 'IT Services',
    exchanges: ['NSE', 'BSE'],
    defaultExchange: 'NSE',
    price: 1547.80,
    change: 64.65,
    changePercent: 4.36,
    open: 1492.00,
    high: 1554.90,
    low: 1488.30,
    prevClose: 1483.15,
    volume: 7634200,
    marketCap: '₹6.42 L Cr',
    peRatio: 24.7,
    badgeBg: '#0ea5e9',
    shortCode: 'INF',
  },
  {
    symbol: 'TATAMOTORS',
    name: 'Tata Motors Limited',
    sector: 'Automobile',
    exchanges: ['NSE', 'BSE'],
    defaultExchange: 'NSE',
    price: 742.30,
    change: 34.45,
    changePercent: 4.87,
    open: 711.00,
    high: 746.80,
    low: 709.20,
    prevClose: 707.85,
    volume: 14892300,
    marketCap: '₹2.73 L Cr',
    peRatio: 11.8,
    badgeBg: '#2563eb',
    shortCode: 'TM',
  },
  {
    symbol: 'BAJFINANCE',
    name: 'Bajaj Finance Limited',
    sector: 'Banking & Finance',
    exchanges: ['NSE', 'BSE'],
    defaultExchange: 'NSE',
    price: 8920.40,
    change: 336.40,
    changePercent: 3.92,
    open: 8615.00,
    high: 8960.00,
    low: 8590.50,
    prevClose: 8584.00,
    volume: 1624100,
    marketCap: '₹5.52 L Cr',
    peRatio: 32.6,
    badgeBg: '#0284c7',
    shortCode: 'BF',
  },
  {
    symbol: 'HDFCBANK',
    name: 'HDFC Bank Limited',
    sector: 'Banking & Finance',
    exchanges: ['NSE', 'BSE'],
    defaultExchange: 'NSE',
    price: 1784.60,
    change: 19.85,
    changePercent: 1.12,
    open: 1768.00,
    high: 1791.20,
    low: 1762.40,
    prevClose: 1764.75,
    volume: 11240500,
    marketCap: '₹13.58 L Cr',
    peRatio: 19.4,
    badgeBg: '#1d4ed8',
    shortCode: 'HDF',
  },
  {
    symbol: 'ICICIBANK',
    name: 'ICICI Bank Limited',
    sector: 'Banking & Finance',
    exchanges: ['NSE', 'BSE'],
    defaultExchange: 'NSE',
    price: 1318.90,
    change: 21.40,
    changePercent: 1.65,
    open: 1301.00,
    high: 1324.75,
    low: 1296.80,
    prevClose: 1297.50,
    volume: 9412800,
    marketCap: '₹9.28 L Cr',
    peRatio: 18.9,
    badgeBg: '#ea580c',
    shortCode: 'ICI',
  },
  {
    symbol: 'SBIN',
    name: 'State Bank of India',
    sector: 'Banking & Finance',
    exchanges: ['NSE', 'BSE'],
    defaultExchange: 'NSE',
    price: 834.25,
    change: 12.60,
    changePercent: 1.53,
    open: 824.00,
    high: 839.40,
    low: 821.10,
    prevClose: 821.65,
    volume: 13520400,
    marketCap: '₹7.44 L Cr',
    peRatio: 10.6,
    badgeBg: '#0369a1',
    shortCode: 'SBI',
  },
  {
    symbol: 'BHARTIARTL',
    name: 'Bharti Airtel Limited',
    sector: 'Telecom',
    exchanges: ['NSE', 'BSE'],
    defaultExchange: 'NSE',
    price: 1642.50,
    change: 18.20,
    changePercent: 1.12,
    open: 1627.00,
    high: 1651.00,
    low: 1621.40,
    prevClose: 1624.30,
    volume: 4219800,
    marketCap: '₹9.36 L Cr',
    peRatio: 54.2,
    badgeBg: '#dc2626',
    shortCode: 'AIR',
  },
  {
    symbol: 'HINDUNILVR',
    name: 'Hindustan Unilever Limited',
    sector: 'FMCG',
    exchanges: ['NSE', 'BSE'],
    defaultExchange: 'NSE',
    price: 2428.70,
    change: -53.10,
    changePercent: -2.14,
    open: 2478.00,
    high: 2484.50,
    low: 2421.00,
    prevClose: 2481.80,
    volume: 1984300,
    marketCap: '₹5.70 L Cr',
    peRatio: 55.3,
    badgeBg: '#4f46e5',
    shortCode: 'HUL',
  },
  {
    symbol: 'ITC',
    name: 'ITC Limited',
    sector: 'FMCG',
    exchanges: ['NSE', 'BSE'],
    defaultExchange: 'NSE',
    price: 428.10,
    change: -8.38,
    changePercent: -1.92,
    open: 436.00,
    high: 437.40,
    low: 426.50,
    prevClose: 436.48,
    volume: 16420100,
    marketCap: '₹5.35 L Cr',
    peRatio: 26.1,
    badgeBg: '#334155',
    shortCode: 'ITC',
  },
  {
    symbol: 'SUNPHARMA',
    name: 'Sun Pharmaceutical Industries',
    sector: 'Pharma',
    exchanges: ['NSE', 'BSE'],
    defaultExchange: 'NSE',
    price: 1701.50,
    change: -30.48,
    changePercent: -1.76,
    open: 1730.00,
    high: 1734.80,
    low: 1696.20,
    prevClose: 1731.98,
    volume: 2345600,
    marketCap: '₹4.08 L Cr',
    peRatio: 36.8,
    badgeBg: '#d97706',
    shortCode: 'SUN',
  },
  {
    symbol: 'LT',
    name: 'Larsen & Toubro Limited',
    sector: 'Metals & Infra',
    exchanges: ['NSE', 'BSE'],
    defaultExchange: 'NSE',
    price: 3685.40,
    change: -22.60,
    changePercent: -0.61,
    open: 3710.00,
    high: 3722.00,
    low: 3672.10,
    prevClose: 3708.00,
    volume: 1842300,
    marketCap: '₹5.06 L Cr',
    peRatio: 35.4,
    badgeBg: '#0f766e',
    shortCode: 'LT',
  },
  {
    symbol: 'WIPRO',
    name: 'Wipro Limited',
    sector: 'IT Services',
    exchanges: ['NSE', 'BSE'],
    defaultExchange: 'BSE',
    price: 548.90,
    change: 7.45,
    changePercent: 1.38,
    open: 542.00,
    high: 551.80,
    low: 539.60,
    prevClose: 541.45,
    volume: 5194200,
    marketCap: '₹2.87 L Cr',
    peRatio: 23.1,
    badgeBg: '#7c3aed',
    shortCode: 'WIP',
  },
  {
    symbol: 'MARUTI',
    name: 'Maruti Suzuki India Limited',
    sector: 'Automobile',
    exchanges: ['NSE', 'BSE'],
    defaultExchange: 'BSE',
    price: 12185.00,
    change: -112.40,
    changePercent: -0.91,
    open: 12290.00,
    high: 12340.00,
    low: 12145.00,
    prevClose: 12297.40,
    volume: 412500,
    marketCap: '₹3.83 L Cr',
    peRatio: 26.9,
    badgeBg: '#e11d48',
    shortCode: 'MS',
  },
  {
    symbol: 'TITAN',
    name: 'Titan Company Limited',
    sector: 'FMCG',
    exchanges: ['NSE', 'BSE'],
    defaultExchange: 'NSE',
    price: 3412.60,
    change: 41.30,
    changePercent: 1.23,
    open: 3375.00,
    high: 3428.00,
    low: 3368.00,
    prevClose: 3371.30,
    volume: 1348900,
    marketCap: '₹3.03 L Cr',
    peRatio: 74.5,
    badgeBg: '#059669',
    shortCode: 'TIT',
  },
];

/**
 * Deterministic pseudo-random OHLCV series generator anchored to the stock's current price
 */
export function generateCandlestickSeries(symbol, timeframe = '1D', currentPrice = 1548.75) {
  const tf = CHART_TIMEFRAMES.find((t) => t.id === timeframe) || CHART_TIMEFRAMES[4];
  const count = tf.points;
  const stepSec = tf.stepSec;

  // Deterministic seed from symbol + timeframe
  let seed = 0;
  const key = `${symbol}-${timeframe}`;
  for (let i = 0; i < key.length; i += 1) {
    seed = (seed * 31 + key.charCodeAt(i)) % 2147483647;
  }
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const nowSec = Math.floor(Date.now() / 1000);
  // Align to clean step interval
  const endSec = nowSec - (nowSec % stepSec);
  const volatility =
    timeframe === '1Y'
      ? 0.022
      : timeframe === '3M'
      ? 0.016
      : timeframe === '1M'
      ? 0.012
      : timeframe === '1W'
      ? 0.007
      : 0.0045;

  // Build backwards or forwards then scale end to currentPrice
  const raw = [];
  let cursor = currentPrice * (0.94 + nextRand() * 0.04);

  for (let i = 0; i < count; i += 1) {
    const time = endSec - (count - 1 - i) * stepSec;
    const drift = (currentPrice - cursor) / Math.max(4, count - i);
    const shock = (nextRand() - 0.48) * currentPrice * volatility;
    const open = cursor;
    let close = Math.max(10, open + drift + shock);
    if (i === count - 1) {
      close = currentPrice;
    }
    const wickUp = Math.abs(nextRand()) * currentPrice * volatility * 0.7;
    const wickDown = Math.abs(nextRand()) * currentPrice * volatility * 0.7;
    const high = Math.max(open, close) + wickUp;
    const low = Math.max(5, Math.min(open, close) - wickDown);
    const volume = Math.round(150000 + nextRand() * 680000);

    raw.push({
      time,
      open: Number(open.toFixed(2)),
      high: Number(high.toFixed(2)),
      low: Number(low.toFixed(2)),
      close: Number(close.toFixed(2)),
      volume,
    });
    cursor = close;
  }

  return raw;
}

const INDEX_TIMEFRAME_SPEC = {
  '1m': { points: 48, stepSec: 60, vol: 0.0025 },
  '5m': { points: 54, stepSec: 300, vol: 0.0032 },
  '15m': { points: 56, stepSec: 900, vol: 0.004 },
  '30m': { points: 56, stepSec: 1800, vol: 0.0048 },
  '1h': { points: 60, stepSec: 3600, vol: 0.0055 },
  '1D': { points: 72, stepSec: 300, vol: 0.0045 },
  '1W': { points: 56, stepSec: 3600, vol: 0.007 },
  '1M': { points: 30, stepSec: 86400, vol: 0.012 },
  '3M': { points: 90, stepSec: 86400, vol: 0.016 },
  '6M': { points: 90, stepSec: 86400 * 2, vol: 0.018 },
  '1Y': { points: 120, stepSec: 86400 * 3, vol: 0.022 },
  '5Y': { points: 130, stepSec: 86400 * 14, vol: 0.032 },
};

/**
 * Deterministic OHLCV series generator for simulated market indices (1D..5Y)
 */
export function generateIndexCandlestickSeries(indexId, timeframe = '1D', currentValue = 25296.4) {
  const spec = INDEX_TIMEFRAME_SPEC[timeframe] || INDEX_TIMEFRAME_SPEC['1D'];
  const { points: count, stepSec, vol } = spec;

  let seed = 0;
  const key = `IDX-${indexId}-${timeframe}`;
  for (let i = 0; i < key.length; i += 1) {
    seed = (seed * 31 + key.charCodeAt(i)) % 2147483647;
  }
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const nowSec = Math.floor(Date.now() / 1000);
  const endSec = nowSec - (nowSec % stepSec);
  const raw = [];
  let cursor = currentValue * (0.94 + nextRand() * 0.04);

  for (let i = 0; i < count; i += 1) {
    const time = endSec - (count - 1 - i) * stepSec;
    const drift = (currentValue - cursor) / Math.max(4, count - i);
    const shock = (nextRand() - 0.48) * currentValue * vol;
    const open = cursor;
    let close = Math.max(100, open + drift + shock);
    if (i === count - 1) close = currentValue;

    const wickUp = Math.abs(nextRand()) * currentValue * vol * 0.6;
    const wickDown = Math.abs(nextRand()) * currentValue * vol * 0.6;
    const high = Math.max(open, close) + wickUp;
    const low = Math.max(50, Math.min(open, close) - wickDown);
    const volume = Math.round(1200000 + nextRand() * 3800000);

    raw.push({
      time,
      open: Number(open.toFixed(2)),
      high: Number(high.toFixed(2)),
      low: Number(low.toFixed(2)),
      close: Number(close.toFixed(2)),
      volume,
    });
    cursor = close;
  }

  return raw;
}

export const MOCK_INITIAL_USER = {
  id: 'usr_tv_01',
  name: 'Rohan Sharma',
  initials: 'R',
  email: 'rohan.sharma@tradeverse.in',
  experienceLevel: 'Intermediate Learner',
  joinedDate: '2026-09-14',
  preferredExchange: 'NSE',
  defaultOrderType: 'MARKET',
  riskProfile: 'Balanced Growth',
  notificationsEnabled: true,
  priceAlertsEnabled: true,
};

export const MOCK_INITIAL_WALLET = {
  initialBalance: INITIAL_VIRTUAL_BALANCE,
  availableBalance: INITIAL_VIRTUAL_BALANCE,
  reservedBalance: 0,
  realizedPnL: 0,
  currency: 'INR',
  capitalGranted: true,
};

export const MOCK_INITIAL_HOLDINGS = [];

export const MOCK_INITIAL_ORDERS = [];

export const MOCK_INITIAL_WATCHLIST = [];

export function getStockPrice(stock, exchange = 'NSE') {
  if (!stock) return 0;
  if (stock.prices && typeof stock.prices[exchange] === 'number') {
    return stock.prices[exchange];
  }
  return stock.price;
}

export const MOCK_PERFORMANCE_SERIES = {
  '1W': [
    { label: 'Mon', value: 1042000, growth: 4.2 },
    { label: 'Tue', value: 1048500, growth: 4.85 },
    { label: 'Wed', value: 1045200, growth: 4.52 },
    { label: 'Thu', value: 1059800, growth: 5.98 },
    { label: 'Fri', value: 1071400, growth: 7.14 },
    { label: 'Today', value: 1082400, growth: 8.24 },
  ],
  '1M': [
    { label: 'Wk 1', value: 1012000, growth: 1.2 },
    { label: 'Wk 2', value: 1029400, growth: 2.94 },
    { label: 'Wk 3', value: 1051200, growth: 5.12 },
    { label: 'Wk 4', value: 1068900, growth: 6.89 },
    { label: 'Now', value: 1082400, growth: 8.24 },
  ],
  '3M': [
    { label: 'Sep', value: 1000000, growth: 0.0 },
    { label: 'Sep 15', value: 1014500, growth: 1.45 },
    { label: 'Oct 1', value: 1026800, growth: 2.68 },
    { label: 'Oct 15', value: 1021300, growth: 2.13 },
    { label: 'Nov 1', value: 1046900, growth: 4.69 },
    { label: 'Nov 15', value: 1061200, growth: 6.12 },
    { label: 'Dec 1', value: 1073500, growth: 7.35 },
    { label: 'Today', value: 1082400, growth: 8.24 },
  ],
  '1Y': [
    { label: 'Q1', value: 1000000, growth: 0.0 },
    { label: 'Q2', value: 1031500, growth: 3.15 },
    { label: 'Q3', value: 1058200, growth: 5.82 },
    { label: 'Q4', value: 1082400, growth: 8.24 },
  ],
};

export const MOCK_LEARNING_MODULES = [
  {
    id: 'mod-basics',
    category: 'Beginner Guide',
    title: 'Stock Market Basics for Beginners',
    duration: '12 min',
    level: 'Beginner',
    completed: true,
    summary:
      'Understand how NSE and BSE work, what owning a share represents, and how market prices move through supply and demand.',
    keyPoints: [
      'What is Stock Market? — A regulated marketplace where buyers and sellers exchange ownership shares of listed companies.',
      'NSE vs BSE — India’s two primary exchanges; NIFTY 50 tracks top 50 NSE companies and SENSEX tracks top 30 BSE companies.',
      'Primary vs Secondary Market — IPOs raise capital for firms; daily paper trading simulates secondary market order flow.',
      'Market Capitalization — Total company value = Share Price × Total Outstanding Shares.',
    ],
  },
  {
    id: 'mod-how-trading',
    category: 'Market Basics',
    title: 'How Trading & Order Types Work',
    duration: '10 min',
    level: 'Beginner',
    completed: true,
    summary:
      'Master Market Orders vs Limit Orders, bid-ask spreads, volume, and settlement cycles in Indian equities.',
    keyPoints: [
      'Market Order — Executes immediately at the best available permitted market price.',
      'Limit Order — Executes only at your chosen target price or better, giving strict price control.',
      'Buy vs Sell — Going long means buying low to sell higher; selling exits an existing holding to lock profit or cut loss.',
      'Virtual Brokerage & STT — Understanding realistic transaction costs protects your net returns.',
    ],
  },
  {
    id: 'mod-candlesticks',
    category: 'Trading Strategies',
    title: 'Reading Candlestick Patterns',
    duration: '15 min',
    level: 'Intermediate',
    completed: false,
    summary:
      'Decode Open, High, Low, Close (OHLC) bars, bullish/bearish engulfing candles, Doji indecision, and Hammer reversals.',
    keyPoints: [
      'Green (Bullish) Candle — Close price is higher than Open price, showing buyer strength.',
      'Red (Bearish) Candle — Close price is lower than Open price, showing selling pressure.',
      'Wicks & Shadows — Long upper or lower wicks highlight price rejection zones and intraday volatility.',
      'Volume Confirmation — High volume breakouts are stronger signals than low-volume price drifts.',
    ],
  },
  {
    id: 'mod-risk',
    category: 'Risk Management',
    title: 'Risk Management & Position Sizing',
    duration: '14 min',
    level: 'Essential',
    completed: false,
    summary:
      'Protect your ₹10,00,000 virtual capital using the 1–2% risk rule, diversification across sectors, and disciplined stop-loss levels.',
    keyPoints: [
      'Never Risk Everything on One Stock — Diversify across IT, Banking, FMCG, Auto, and Pharma.',
      'Position Sizing — Allocate capital proportionally rather than guessing quantities.',
      'Risk-to-Reward Ratio — Aim for at least 1:2 (risk ₹1 to target ₹2 upside).',
      'Emotional Discipline — Paper trading builds calm execution before ever touching real markets.',
    ],
  },
  {
    id: 'mod-technical',
    category: 'Trading Strategies',
    title: 'Technical Analysis: Moving Averages & Trends',
    duration: '18 min',
    level: 'Intermediate',
    completed: false,
    summary:
      'Use Simple Moving Averages (SMA 20/50), support & resistance levels, and trendlines to spot momentum cleanly.',
    keyPoints: [
      'Uptrend vs Downtrend — Higher highs and higher lows indicate bullish structure.',
      'Support & Resistance — Price zones where buying demand or selling supply historically clusters.',
      'SMA Crossover — When a short-term average crosses above a long-term average, momentum is strengthening.',
    ],
  },
  {
    id: 'mod-buy-sell',
    category: 'Beginner Guide',
    title: 'Buy vs Sell: Timing Entries & Exits',
    duration: '11 min',
    level: 'Beginner',
    completed: false,
    summary:
      'Learn when to accumulate quality companies, how to scale out partial profits, and when to exit losing trades early.',
    keyPoints: [
      'Entry Checklist — Check trend, day high/low range, sector strength, and position size before clicking Buy.',
      'Average Buying Price — Buying in tranches lowers cost basis if fundamentals remain strong.',
      'Taking Profits — Realized P&L only locks in when you sell; unrealized P&L fluctuates with market price.',
    ],
  },
];
