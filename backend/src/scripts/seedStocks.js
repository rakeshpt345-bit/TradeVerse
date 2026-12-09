import { connectDatabase, disconnectDatabase } from '../config/database.js';
import Stock from '../models/Stock.js';
import { logger } from '../utils/logger.js';
import { rupeesToPaise } from '../utils/money.js';

export const BASE_STOCK_UNIVERSE = [
  {
    symbol: 'RELIANCE',
    companyName: 'Reliance Industries Limited',
    ISIN: 'INE002A01018',
    sector: 'Oil & Gas',
    price: 1548.75,
    open: 1528.0,
    high: 1559.4,
    low: 1522.1,
    prevClose: 1524.55,
    volume: 8425610,
    marketCap: '₹20.94 L Cr',
    peRatio: 28.4,
    badgeBg: '#f59e0b',
    shortCode: 'RIL',
  },
  {
    symbol: 'TCS',
    companyName: 'Tata Consultancy Services Ltd',
    ISIN: 'INE467B01029',
    sector: 'IT Services',
    price: 3258.2,
    open: 3218.0,
    high: 3272.5,
    low: 3209.4,
    prevClose: 3211.4,
    volume: 2148920,
    marketCap: '₹11.79 L Cr',
    peRatio: 29.1,
    badgeBg: '#3b82f6',
    shortCode: 'TCS',
  },
  {
    symbol: 'INFY',
    companyName: 'Infosys Limited',
    ISIN: 'INE009A01021',
    sector: 'IT Services',
    price: 1547.8,
    open: 1492.0,
    high: 1554.9,
    low: 1488.3,
    prevClose: 1483.15,
    volume: 7634200,
    marketCap: '₹6.42 L Cr',
    peRatio: 24.7,
    badgeBg: '#0ea5e9',
    shortCode: 'INF',
  },
  {
    symbol: 'TATAMOTORS',
    companyName: 'Tata Motors Limited',
    ISIN: 'INE155A01022',
    sector: 'Automobile',
    price: 742.3,
    open: 711.0,
    high: 746.8,
    low: 709.2,
    prevClose: 707.85,
    volume: 14892300,
    marketCap: '₹2.73 L Cr',
    peRatio: 11.8,
    badgeBg: '#2563eb',
    shortCode: 'TM',
  },
  {
    symbol: 'BAJFINANCE',
    companyName: 'Bajaj Finance Limited',
    ISIN: 'INE296A01024',
    sector: 'Banking & Finance',
    price: 8920.4,
    open: 8615.0,
    high: 8960.0,
    low: 8590.5,
    prevClose: 8584.0,
    volume: 1624100,
    marketCap: '₹5.52 L Cr',
    peRatio: 32.6,
    badgeBg: '#0284c7',
    shortCode: 'BF',
  },
  {
    symbol: 'HDFCBANK',
    companyName: 'HDFC Bank Limited',
    ISIN: 'INE040A01034',
    sector: 'Banking & Finance',
    price: 1784.6,
    open: 1768.0,
    high: 1791.2,
    low: 1762.4,
    prevClose: 1764.75,
    volume: 11240500,
    marketCap: '₹13.58 L Cr',
    peRatio: 19.4,
    badgeBg: '#1d4ed8',
    shortCode: 'HDF',
  },
  {
    symbol: 'ICICIBANK',
    companyName: 'ICICI Bank Limited',
    ISIN: 'INE090A01021',
    sector: 'Banking & Finance',
    price: 1318.9,
    open: 1301.0,
    high: 1324.75,
    low: 1296.8,
    prevClose: 1297.5,
    volume: 9412800,
    marketCap: '₹9.28 L Cr',
    peRatio: 18.9,
    badgeBg: '#ea580c',
    shortCode: 'ICI',
  },
  {
    symbol: 'SBIN',
    companyName: 'State Bank of India',
    ISIN: 'INE062A01020',
    sector: 'Banking & Finance',
    price: 834.25,
    open: 824.0,
    high: 839.4,
    low: 821.1,
    prevClose: 821.65,
    volume: 13520400,
    marketCap: '₹7.44 L Cr',
    peRatio: 10.6,
    badgeBg: '#0369a1',
    shortCode: 'SBI',
  },
  {
    symbol: 'BHARTIARTL',
    companyName: 'Bharti Airtel Limited',
    ISIN: 'INE397D01024',
    sector: 'Telecom',
    price: 1642.5,
    open: 1627.0,
    high: 1651.0,
    low: 1621.4,
    prevClose: 1624.3,
    volume: 4219800,
    marketCap: '₹9.36 L Cr',
    peRatio: 54.2,
    badgeBg: '#dc2626',
    shortCode: 'AIR',
  },
  {
    symbol: 'HINDUNILVR',
    companyName: 'Hindustan Unilever Limited',
    ISIN: 'INE030A01027',
    sector: 'FMCG',
    price: 2428.7,
    open: 2478.0,
    high: 2484.5,
    low: 2421.0,
    prevClose: 2481.8,
    volume: 1984300,
    marketCap: '₹5.70 L Cr',
    peRatio: 55.3,
    badgeBg: '#4f46e5',
    shortCode: 'HUL',
  },
  {
    symbol: 'ITC',
    companyName: 'ITC Limited',
    ISIN: 'INE154A01025',
    sector: 'FMCG',
    price: 428.1,
    open: 436.0,
    high: 437.4,
    low: 426.5,
    prevClose: 436.48,
    volume: 16420100,
    marketCap: '₹5.35 L Cr',
    peRatio: 26.1,
    badgeBg: '#334155',
    shortCode: 'ITC',
  },
  {
    symbol: 'SUNPHARMA',
    companyName: 'Sun Pharmaceutical Industries',
    ISIN: 'INE044A01036',
    sector: 'Pharma',
    price: 1701.5,
    open: 1730.0,
    high: 1734.8,
    low: 1696.2,
    prevClose: 1731.98,
    volume: 2345600,
    marketCap: '₹4.08 L Cr',
    peRatio: 36.8,
    badgeBg: '#d97706',
    shortCode: 'SUN',
  },
  {
    symbol: 'LT',
    companyName: 'Larsen & Toubro Limited',
    ISIN: 'INE018A01030',
    sector: 'Metals & Infra',
    price: 3685.4,
    open: 3710.0,
    high: 3722.0,
    low: 3672.1,
    prevClose: 3708.0,
    volume: 1842300,
    marketCap: '₹5.06 L Cr',
    peRatio: 35.4,
    badgeBg: '#0f766e',
    shortCode: 'LT',
  },
  {
    symbol: 'WIPRO',
    companyName: 'Wipro Limited',
    ISIN: 'INE075A01022',
    sector: 'IT Services',
    price: 548.9,
    open: 542.0,
    high: 551.8,
    low: 539.6,
    prevClose: 541.45,
    volume: 5194200,
    marketCap: '₹2.87 L Cr',
    peRatio: 23.1,
    badgeBg: '#7c3aed',
    shortCode: 'WIP',
  },
  {
    symbol: 'MARUTI',
    companyName: 'Maruti Suzuki India Limited',
    ISIN: 'INE585B01010',
    sector: 'Automobile',
    price: 12185.0,
    open: 12290.0,
    high: 12340.0,
    low: 12145.0,
    prevClose: 12297.4,
    volume: 412500,
    marketCap: '₹3.83 L Cr',
    peRatio: 26.9,
    badgeBg: '#e11d48',
    shortCode: 'MS',
  },
  {
    symbol: 'TITAN',
    companyName: 'Titan Company Limited',
    ISIN: 'INE280A01028',
    sector: 'FMCG',
    price: 3412.6,
    open: 3375.0,
    high: 3428.0,
    low: 3368.0,
    prevClose: 3371.3,
    volume: 1348900,
    marketCap: '₹3.03 L Cr',
    peRatio: 74.5,
    badgeBg: '#059669',
    shortCode: 'TIT',
  },
];

export function buildSeedStockDocuments() {
  const now = new Date();
  const docs = [];

  for (const item of BASE_STOCK_UNIVERSE) {
    for (const exchange of ['NSE', 'BSE']) {
      // Slight realistic spread between NSE and BSE quotes (0.05%)
      const multiplier = exchange === 'BSE' ? 1.0005 : 1;
      docs.push({
        symbol: item.symbol,
        companyName: item.companyName,
        exchange,
        ISIN: item.ISIN,
        sector: item.sector,
        currentPricePaise: rupeesToPaise(item.price * multiplier),
        previousClosePaise: rupeesToPaise(item.prevClose * multiplier),
        openPaise: rupeesToPaise(item.open * multiplier),
        highPaise: rupeesToPaise(item.high * multiplier),
        lowPaise: rupeesToPaise(item.low * multiplier),
        volume: exchange === 'BSE' ? Math.round(item.volume * 0.22) : item.volume,
        marketCap: item.marketCap,
        peRatio: item.peRatio,
        badgeBg: item.badgeBg,
        shortCode: item.shortCode,
        marketStatus: 'OPEN',
        dataSource: 'SIMULATED',
        lastUpdated: now,
      });
    }
  }
  return docs;
}

export async function seedStocks() {
  const docs = buildSeedStockDocuments();
  const operations = docs.map((doc) => ({
    updateOne: {
      filter: { symbol: doc.symbol, exchange: doc.exchange },
      update: { $set: doc },
      upsert: true,
    },
  }));
  const result = await Stock.bulkWrite(operations);
  return {
    totalListings: docs.length,
    upserted: result.upsertedCount,
    modified: result.modifiedCount,
  };
}

// Run directly via `npm run seed`
const isDirectRun =
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop());

if (isDirectRun) {
  try {
    await connectDatabase();
    const summary = await seedStocks();
    logger.info('Seeded TradeVerse NSE & BSE stocks', summary);
    await disconnectDatabase();
    process.exit(0);
  } catch (err) {
    logger.error('Failed to seed stocks', { message: err.message });
    process.exit(1);
  }
}
