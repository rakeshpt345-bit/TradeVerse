export const INITIAL_VIRTUAL_BALANCE = 1000000; // ₹10,00,000

export const EXCHANGES = ['NSE', 'BSE'];

export const CHART_TIMEFRAMES = [
  { id: '1m', label: '1m', points: 48, stepSec: 60 },
  { id: '5m', label: '5m', points: 54, stepSec: 300 },
  { id: '15m', label: '15m', points: 56, stepSec: 900 },
  { id: '1h', label: '1h', points: 60, stepSec: 3600 },
  { id: '1D', label: '1D', points: 72, stepSec: 300 },
  { id: '1W', label: '1W', points: 56, stepSec: 3600 },
  { id: '1M', label: '1M', points: 30, stepSec: 86400 },
  { id: '3M', label: '3M', points: 90, stepSec: 86400 },
  { id: '1Y', label: '1Y', points: 120, stepSec: 86400 * 3 },
];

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
];
