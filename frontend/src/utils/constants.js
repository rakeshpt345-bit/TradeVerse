export const INITIAL_VIRTUAL_BALANCE = 1000000; // ₹10,00,000

export const EXCHANGES = ['NSE', 'BSE'];

export const BACKEND_SUPPORTED_TIMEFRAMES = [
  '1m',
  '5m',
  '15m',
  '30m',
  '1h',
  '1D',
  '1W',
  '1M',
  '3M',
  '1Y',
];

export const INDEX_SUPPORTED_TIMEFRAMES = [
  '1m',
  '5m',
  '15m',
  '30m',
  '1h',
  '1D',
  '1W',
  '1M',
  '3M',
  '6M',
  '1Y',
  '5Y',
];

export const INDEX_TERMINAL_TIMEFRAMES = ['1D', '1W', '1M', '3M', '6M', '1Y', '5Y'];

export const CHART_TIMEFRAMES = [
  { id: '1m', label: '1m', points: 48, stepSec: 60, supported: true },
  { id: '5m', label: '5m', points: 54, stepSec: 300, supported: true },
  { id: '15m', label: '15m', points: 56, stepSec: 900, supported: true },
  { id: '30m', label: '30m', points: 56, stepSec: 1800, supported: true },
  { id: '1h', label: '1h', points: 60, stepSec: 3600, supported: true },
  { id: '1D', label: '1D', points: 72, stepSec: 300, supported: true },
  { id: '1W', label: '1W', points: 56, stepSec: 3600, supported: true },
  { id: '1M', label: '1M', points: 30, stepSec: 86400, supported: true },
  { id: '3M', label: '3M', points: 90, stepSec: 86400, supported: true },
  { id: '6M', label: '6M', points: 0, stepSec: 86400, supported: false },
  { id: '1Y', label: '1Y', points: 120, stepSec: 86400 * 3, supported: true },
  { id: '5Y', label: '5Y', points: 0, stepSec: 86400 * 7, supported: false },
  { id: 'ALL', label: 'ALL', points: 0, stepSec: 86400 * 30, supported: false },
];

export const TERMINAL_TIMEFRAMES = ['1D', '1W', '1M', '3M', '6M', '1Y', '5Y', 'ALL'];

export const INTRADAY_TIMEFRAMES = ['1m', '5m', '15m', '30m', '1h'];

export const DATA_DISCLAIMER =
  'Simulated Market Data (Educational Paper Trading) • Virtual Trading – No Real Money';

export const SECTORS = [
  'All Sectors',
  'IT Services',
  'Banking & Finance',
  'Oil & Gas',
  'Automobile',
  'FMCG',
  'Pharma',
  'Metals & Infra',
  'Telecom',
  'Power & Energy',
  'Capital Goods',
  'Consumer & Retail',
];
