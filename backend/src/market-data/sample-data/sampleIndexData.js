import { SYNTHETIC_DATA_MODE, SYNTHETIC_SOURCE_TYPE } from './instruments.js';

export const SYNTHETIC_INDICES = [
  {
    id: 'SENSEX',
    name: 'SENSEX',
    symbol: 'SENSEX',
    exchange: 'BSE',
    value: 82640.17,
    change: 724.09,
    changePercent: 0.88,
    open: 82010.45,
    high: 82790.3,
    low: 81945.1,
    prevClose: 81916.08,
    sparkline: [
      81916, 81980, 82040, 82010, 82120, 82195, 82160, 82245, 82310, 82280, 82390,
      82440, 82410, 82530, 82585, 82640.17,
    ],
    sourceType: SYNTHETIC_SOURCE_TYPE,
    dataMode: SYNTHETIC_DATA_MODE,
  },
  {
    id: 'NIFTY50',
    name: 'NIFTY 50',
    symbol: 'NIFTY 50',
    exchange: 'NSE',
    value: 25296.4,
    change: 209.15,
    changePercent: 0.83,
    open: 25115.2,
    high: 25340.8,
    low: 25095.6,
    prevClose: 25087.25,
    sparkline: [
      25087, 25105, 25130, 25118, 25165, 25180, 25152, 25195, 25220, 25205, 25240,
      25265, 25250, 25285, 25270, 25296.4,
    ],
    sourceType: SYNTHETIC_SOURCE_TYPE,
    dataMode: SYNTHETIC_DATA_MODE,
  },
  {
    id: 'BANKNIFTY',
    name: 'NIFTY BANK',
    symbol: 'BANKNIFTY',
    exchange: 'NSE',
    value: 53420.85,
    change: 348.6,
    changePercent: 0.66,
    open: 53110.0,
    high: 53512.4,
    low: 53042.15,
    prevClose: 53072.25,
    sparkline: [
      53072, 53110, 53145, 53120, 53190, 53230, 53205, 53265, 53310, 53285, 53340,
      53375, 53360, 53395, 53410, 53420.85,
    ],
    sourceType: SYNTHETIC_SOURCE_TYPE,
    dataMode: SYNTHETIC_DATA_MODE,
  },
];

export const INDEX_ALIASES = {
  NIFTY50: 'NIFTY50',
  NIFTY: 'NIFTY50',
  'NIFTY 50': 'NIFTY50',
  NIFTY_50: 'NIFTY50',
  SENSEX: 'SENSEX',
  'BSE SENSEX': 'SENSEX',
  BANKNIFTY: 'BANKNIFTY',
  'BANK NIFTY': 'BANKNIFTY',
  NIFTYBANK: 'BANKNIFTY',
  'NIFTY BANK': 'BANKNIFTY',
  BANK_NIFTY: 'BANKNIFTY',
};

export function resolveIndexId(rawId) {
  const normalized = String(rawId || '')
    .trim()
    .toUpperCase();
  return INDEX_ALIASES[normalized] || normalized;
}
