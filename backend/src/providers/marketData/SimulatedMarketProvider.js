import { EventEmitter } from 'node:events';
import { getEnv } from '../../config/environment.js';
import { stepSyntheticIndex } from '../../market-data/indices/indexSimulator.js';
import {
  SYNTHETIC_DATA_MODE,
  SYNTHETIC_SOURCE_TYPE,
} from '../../market-data/sample-data/instruments.js';
import {
  resolveIndexId,
  SYNTHETIC_INDICES,
} from '../../market-data/sample-data/sampleIndexData.js';
import { generateDeterministicOhlcCandles } from '../../market-data/services/historicalCandleEngine.js';
import marketClockService from '../../market-data/services/marketClockService.js';
import {
  computeDeterministicStockFactor,
  computeNextSyntheticQuote,
} from '../../market-data/stock/stockSimulator.js';
import Stock from '../../models/Stock.js';
import { seedStocks } from '../../scripts/seedStocks.js';
import { ApiError } from '../../utils/ApiError.js';
import { paiseToRupees } from '../../utils/money.js';
import { MarketDataProvider } from './MarketDataProvider.js';

function formatStockDoc(doc, allForSymbol = []) {
  const prices = {
    NSE: paiseToRupees(doc.currentPricePaise),
    BSE: paiseToRupees(doc.currentPricePaise),
  };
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
    sourceType: SYNTHETIC_SOURCE_TYPE,
    dataMode: SYNTHETIC_DATA_MODE,
    simulationLabel: 'SYNTHETIC DATA',
    lastUpdated: doc.lastUpdated?.toISOString() || new Date().toISOString(),
  };
}

export class SimulatedMarketProvider extends MarketDataProvider {
  constructor() {
    super();
    this.emitter = new EventEmitter();
    this.indices = SYNTHETIC_INDICES.map((item) => ({
      ...item,
      sparkline: [...item.sparkline],
    }));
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
    const clock = marketClockService.getClockState();
    return this.indices.map((idx) => ({
      ...idx,
      sourceType: SYNTHETIC_SOURCE_TYPE,
      dataMode: SYNTHETIC_DATA_MODE,
      simulationLabel: 'SYNTHETIC DATA',
      lastUpdated: clock.simulationTimestamp,
    }));
  }

  async getIndex(indexId) {
    const resolved = resolveIndexId(indexId);
    if (!resolved) {
      throw new ApiError(400, 'Index identifier is required.', 'INVALID_INDEX');
    }
    const found = this.indices.find((idx) => idx.id === resolved);
    if (!found) {
      throw new ApiError(404, `Market index "${indexId}" was not found.`, 'INDEX_NOT_FOUND');
    }
    return {
      ...found,
      dataSource: 'SIMULATED',
      sourceType: SYNTHETIC_SOURCE_TYPE,
      dataMode: SYNTHETIC_DATA_MODE,
      simulationLabel: 'SYNTHETIC DATA',
      lastUpdated: new Date().toISOString(),
    };
  }

  async getCandles(symbol, timeframe = '1D', exchange = 'NSE') {
    const stock = await this.getStock(symbol, exchange);
    const clock = marketClockService.getClockState();
    return generateDeterministicOhlcCandles({
      symbol: `${stock.symbol}:${stock.activeExchange}`,
      timeframe,
      anchorPrice: stock.price,
      anchorTimeMs: clock.simulationTimestampMs,
    });
  }

  async getIndexCandles(indexId, timeframe = '1D') {
    const index = await this.getIndex(indexId);
    const clock = marketClockService.getClockState();
    return generateDeterministicOhlcCandles({
      symbol: index.id,
      timeframe,
      anchorPrice: index.value,
      anchorTimeMs: clock.simulationTimestampMs,
    });
  }

  subscribe(symbol, listener) {
    this.emitter.on(`price:${String(symbol).toUpperCase()}`, listener);
  }

  unsubscribe(symbol, listener) {
    this.emitter.off(`price:${String(symbol).toUpperCase()}`, listener);
  }

  /**
   * Controlled deterministic synthetic market tick synchronized with marketClockService.
   * Uses a single MongoDB bulkWrite instead of sequential N+1 doc.save() round-trips,
   * and only advances the clock or emits in-memory events after DB persistence succeeds.
   */
  async simulateMarketTick(deltaFactorFn = null) {
    await this.ensureSeeded();
    const env = getEnv();
    const nextTickNumber = marketClockService.tickCount + 1;
    const seed = env.SIMULATION_SEED || 'tradeverse-demo';
    const docs = await Stock.find().lean();
    const now = new Date();
    const nowIso = now.toISOString();

    const bulkOps = [];
    const updates = [];

    for (const doc of docs) {
      const factor =
        typeof deltaFactorFn === 'function'
          ? deltaFactorFn(doc)
          : computeDeterministicStockFactor({
              symbol: doc.symbol,
              exchange: doc.exchange,
              tickNumber: nextTickNumber,
              seed,
            });

      const nextQuote = computeNextSyntheticQuote({
        currentPricePaise: doc.currentPricePaise,
        highPaise: doc.highPaise,
        lowPaise: doc.lowPaise,
        factor,
        tickNumber: nextTickNumber,
        symbol: doc.symbol,
        seed,
      });

      const nextVolume = doc.volume + nextQuote.addedVolume;
      bulkOps.push({
        updateOne: {
          filter: { _id: doc._id },
          update: {
            $set: {
              currentPricePaise: nextQuote.currentPricePaise,
              highPaise: nextQuote.highPaise,
              lowPaise: nextQuote.lowPaise,
              volume: nextVolume,
              lastUpdated: now,
            },
          },
        },
      });

      const price = paiseToRupees(nextQuote.currentPricePaise);
      const prevClose = paiseToRupees(doc.previousClosePaise);
      const change = Number((price - prevClose).toFixed(2));
      const changePercent =
        prevClose > 0 ? Number(((change / prevClose) * 100).toFixed(2)) : 0;

      updates.push({
        symbol: doc.symbol,
        exchange: doc.exchange,
        price,
        open: paiseToRupees(doc.openPaise),
        high: paiseToRupees(nextQuote.highPaise),
        low: paiseToRupees(nextQuote.lowPaise),
        volume: nextVolume,
        change,
        changePercent,
        source: 'SIMULATED',
        sourceType: SYNTHETIC_SOURCE_TYPE,
        dataMode: SYNTHETIC_DATA_MODE,
        simulationLabel: 'SYNTHETIC DATA',
        timestamp: nowIso,
      });
    }

    let modifiedCount = 0;
    if (bulkOps.length > 0) {
      const writeResult = await Stock.bulkWrite(bulkOps, { ordered: false });
      modifiedCount = writeResult?.modifiedCount ?? bulkOps.length;
    }

    // Advance centralized clock and emit local events ONLY after bulk persistence succeeds
    const clock = marketClockService.advanceTick();
    for (const payload of updates) {
      payload.simulationTimestamp = clock.simulationTimestamp;
      this.emitter.emit(`price:${payload.symbol}`, payload);
    }

    const indexUpdates = this.indices.map((idx) => {
      const updated = stepSyntheticIndex(idx, {
        tickNumber: clock.tickCount,
        seed,
        deltaFactor: typeof deltaFactorFn === 'function' ? 1.0005 : null,
      });
      return {
        id: updated.id,
        symbol: updated.symbol,
        exchange: updated.exchange,
        value: updated.value,
        change: updated.change,
        changePercent: updated.changePercent,
        source: 'SIMULATED',
        sourceType: SYNTHETIC_SOURCE_TYPE,
        dataMode: SYNTHETIC_DATA_MODE,
        simulationLabel: 'SYNTHETIC DATA',
        timestamp: nowIso,
        simulationTimestamp: clock.simulationTimestamp,
      };
    });

    return {
      stockUpdates: updates,
      indexUpdates,
      clock,
      persistedCount: modifiedCount,
    };
  }
}
