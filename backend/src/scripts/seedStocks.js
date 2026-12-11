import { connectDatabase, disconnectDatabase } from '../config/database.js';
import {
  SYNTHETIC_DATA_MODE,
  SYNTHETIC_SOURCE_TYPE,
  SYNTHETIC_STOCK_UNIVERSE,
} from '../market-data/sample-data/instruments.js';
import Stock from '../models/Stock.js';
import { logger } from '../utils/logger.js';
import { rupeesToPaise } from '../utils/money.js';

export const BASE_STOCK_UNIVERSE = SYNTHETIC_STOCK_UNIVERSE;

export function buildSeedStockDocuments() {
  const now = new Date();
  const docs = [];

  for (const item of SYNTHETIC_STOCK_UNIVERSE) {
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
        dataSource: SYNTHETIC_DATA_MODE,
        sourceType: item.sourceType || SYNTHETIC_SOURCE_TYPE,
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
    logger.info('Seeded TradeVerse synthetic NSE & BSE stocks', summary);
    await disconnectDatabase();
    process.exit(0);
  } catch (err) {
    logger.error('Failed to seed stocks', { message: err.message });
    process.exit(1);
  }
}
