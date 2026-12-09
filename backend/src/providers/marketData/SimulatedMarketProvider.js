import { EventEmitter } from 'node:events';
import Stock from '../../models/Stock.js';
import { seedStocks } from '../../scripts/seedStocks.js';
import { ApiError } from '../../utils/ApiError.js';
import { paiseToRupees } from '../../utils/money.js';
import { MarketDataProvider } from './MarketDataProvider.js';

const TIMEFRAME_CONFIG = {
  '1m': { points: 48, stepSec: 60 },
  '5m': { points: 54, stepSec: 300 },
  '15m': { points: 56, stepSec: 900 },
  '1h': { points: 60, stepSec: 3600 },
  '1D': { points: 72, stepSec: 300 },
  '1W': { points: 56, stepSec: 3600 },
  '1M': { points: 30, stepSec: 86400 },
  '3M': { points: 90, stepSec: 86400 },
  '1Y': { points: 120, stepSec: 86400 * 3 },
};

function formatStockDoc(doc, allForSymbol = []) {
  const prices = { NSE: paiseToRupees(doc.currentPricePaise), BSE: paiseToRupees(doc.currentPricePaise) };
  const exchanges = [];

  for (const item of allForSymbol) {
    prices[item.exchange] = paiseToRupees(item.currentPricePaise);
    if (!exchanges.includes(item.exchange)) exchanges.push(item.exchange);
  }
  if (!exchanges.includes(doc.exchange)) exchanges.push(doc.exchange);

  const price = paiseToRupees(doc.currentPricePaise);
  const prevClose = paiseToRupees(doc.previousClosePaise);
  const change = Number((price - prevClose).toFixed(2));
  const changePercent =
    prevClose > 0 ? Number(((change / prevClose) * 100).toFixed(2)) : 0;

  return {
    id: doc._id.toString(),
    symbol: doc.symbol,
    name: doc.companyName,
    companyName: doc.companyName,
    sector: doc.sector,
    ISIN: doc.ISIN,
    exchanges: exchanges.length > 0 ? exchanges : ['NSE', 'BSE'],
    defaultExchange: doc.exchange,
    activeExchange: doc.exchange,
    price,
    prices,
    change,
    changePercent,
    open: paiseToRupees(doc.openPaise),
    high: paiseToRupees(doc.highPaise),
    low: paiseToRupees(doc.lowPaise),
    prevClose,
    volume: doc.volume,
    marketCap: doc.marketCap,
    peRatio: doc.peRatio,
    badgeBg: doc.badgeBg,
    shortCode: doc.shortCode || doc.symbol.slice(0, 3),
    marketStatus: doc.marketStatus,
    dataSource: 'SIMULATED',
    lastUpdated: doc.lastUpdated?.toISOString() || new Date().toISOString(),
  };
}

function generateDeterministicCandles(symbol, timeframe = '1D', currentPrice = 1548.75) {
  const tf = TIMEFRAME_CONFIG[timeframe] || TIMEFRAME_CONFIG['1D'];
  const { points: count, stepSec } = tf;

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

  const raw = [];
  let cursor = currentPrice * (0.94 + nextRand() * 0.04);

  for (let i = 0; i < count; i += 1) {
    const time = endSec - (count - 1 - i) * stepSec;
    const drift = (currentPrice - cursor) / Math.max(4, count - i);
    const shock = (nextRand() - 0.48) * currentPrice * volatility;
    const open = cursor;
    let close = Math.max(10, open + drift + shock);
    if (i === count - 1) close = currentPrice;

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

export class SimulatedMarketProvider extends MarketDataProvider {
  constructor() {
    super();
    this.emitter = new EventEmitter();
    this.indices = [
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
      },
    ];
  }

  async ensureSeeded() {
    const count = await Stock.countDocuments();
    if (count === 0) {
      await seedStocks();
    }
  }

  async getStocks({ exchange = 'ALL', query = '', sector = 'All Sectors' } = {}) {
    await this.ensureSeeded();
    const allDocs = await Stock.find().sort({ symbol: 1, exchange: 1 }).lean();

    const bySymbol = new Map();
    for (const doc of allDocs) {
      if (!bySymbol.has(doc.symbol)) bySymbol.set(doc.symbol, []);
      bySymbol.get(doc.symbol).push(doc);
    }

    const q = String(query || '').trim().toLowerCase();
    const results = [];

    for (const [, docs] of bySymbol.entries()) {
      const preferredDoc =
        exchange === 'BSE'
          ? docs.find((d) => d.exchange === 'BSE') || docs[0]
          : docs.find((d) => d.exchange === 'NSE') || docs[0];

      if (exchange !== 'ALL' && !docs.some((d) => d.exchange === exchange)) {
        continue;
      }
      if (sector && sector !== 'All Sectors' && preferredDoc.sector !== sector) {
        continue;
      }
      if (
        q &&
        !preferredDoc.symbol.toLowerCase().includes(q) &&
        !preferredDoc.companyName.toLowerCase().includes(q) &&
        !preferredDoc.sector.toLowerCase().includes(q)
      ) {
        continue;
      }

      results.push(formatStockDoc(preferredDoc, docs));
    }

    return results;
  }

  async getStock(symbol, exchange = 'NSE') {
    await this.ensureSeeded();
    const sym = String(symbol || '').trim().toUpperCase();
    const ex = String(exchange || 'NSE').trim().toUpperCase();

    if (!sym) {
      throw new ApiError(400, 'Stock symbol is required.', 'INVALID_SYMBOL');
    }

    const docs = await Stock.find({ symbol: sym }).lean();
    if (!docs || docs.length === 0) {
      throw new ApiError(404, `Stock "${sym}" was not found.`, 'STOCK_NOT_FOUND');
    }

    const target = docs.find((d) => d.exchange === ex);
    if (!target) {
      throw new ApiError(
        404,
        `Stock "${sym}" is not listed on ${ex}.`,
        'STOCK_NOT_FOUND'
      );
    }

    return formatStockDoc(target, docs);
  }

  async getIndices() {
    return this.indices.map((idx) => ({ ...idx }));
  }

  async getCandles(symbol, timeframe = '1D', exchange = 'NSE') {
    const stock = await this.getStock(symbol, exchange);
    return generateDeterministicCandles(stock.symbol, timeframe, stock.price);
  }

  subscribe(symbol, listener) {
    this.emitter.on(`price:${String(symbol).toUpperCase()}`, listener);
  }

  unsubscribe(symbol, listener) {
    this.emitter.off(`price:${String(symbol).toUpperCase()}`, listener);
  }

  /**
   * Controlled educational simulation tick.
   * Accepts an optional deterministic delta function or uses bounded random walk.
   */
  async simulateMarketTick(deltaFactorFn = null) {
    await this.ensureSeeded();
    const docs = await Stock.find();
    const now = new Date();
    const updates = [];

    for (const doc of docs) {
      const factor =
        typeof deltaFactorFn === 'function'
          ? deltaFactorFn(doc)
          : 1 + (Math.random() - 0.495) * 0.004;

      const nextPricePaise = Math.max(100, Math.round(doc.currentPricePaise * factor));
      doc.currentPricePaise = nextPricePaise;
      doc.highPaise = Math.max(doc.highPaise, nextPricePaise);
      doc.lowPaise = Math.min(doc.lowPaise, nextPricePaise);
      doc.volume += Math.round(Math.random() * 1200);
      doc.lastUpdated = now;
      await doc.save();

      const price = paiseToRupees(nextPricePaise);
      const prevClose = paiseToRupees(doc.previousClosePaise);
      const change = Number((price - prevClose).toFixed(2));
      const changePercent =
        prevClose > 0 ? Number(((change / prevClose) * 100).toFixed(2)) : 0;

      const payload = {
        symbol: doc.symbol,
        exchange: doc.exchange,
        price,
        change,
        changePercent,
        source: 'SIMULATED',
        timestamp: now.toISOString(),
      };
      updates.push(payload);
      this.emitter.emit(`price:${doc.symbol}`, payload);
    }

    // Update simulated indices
    const indexUpdates = this.indices.map((idx) => {
      const factor =
        typeof deltaFactorFn === 'function'
          ? 1.0005
          : 1 + (Math.random() - 0.495) * 0.0014;
      const nextVal = Number(Math.max(100, idx.value * factor).toFixed(2));
      const chg = Number((nextVal - idx.prevClose).toFixed(2));
      const chgPct = Number(((chg / idx.prevClose) * 100).toFixed(2));
      idx.value = nextVal;
      idx.change = chg;
      idx.changePercent = chgPct;
      idx.high = Math.max(idx.high, nextVal);
      idx.low = Math.min(idx.low, nextVal);
      idx.sparkline = [...idx.sparkline.slice(1), nextVal];
      return {
        id: idx.id,
        symbol: idx.symbol,
        value: nextVal,
        change: chg,
        changePercent: chgPct,
        source: 'SIMULATED',
        timestamp: now.toISOString(),
      };
    });

    return { stockUpdates: updates, indexUpdates };
  }
}
