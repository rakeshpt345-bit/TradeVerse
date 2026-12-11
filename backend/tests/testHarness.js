import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { resetEnvCache } from '../src/config/environment.js';
import { seedStocks } from '../src/scripts/seedStocks.js';
import { resetMarketDataProvider } from '../src/services/marketData.service.js';

export async function startReplicaSetMongo() {
  if (process.env.MONGODB_TEST_URI) {
    const uri = process.env.MONGODB_TEST_URI;
    await mongoose.connect(uri);
    resetEnvCache({ MONGODB_URI: uri });
    resetMarketDataProvider();
    await mongoose.connection.syncIndexes();
    await seedStocks();
    return {
      uri,
      async stop() {
        await mongoose.disconnect();
      },
    };
  }

  const replSet = await MongoMemoryReplSet.create({
    replSet: {
      count: 1,
      storageEngine: 'wiredTiger',
    },
    instanceOpts: [{ launchTimeout: 60000 }],
  });

  const uri = replSet.getUri('tradeverse_test');
  await mongoose.connect(uri);
  resetEnvCache({ MONGODB_URI: uri });
  resetMarketDataProvider();
  await mongoose.connection.syncIndexes();
  await seedStocks();

  return {
    uri,
    async stop() {
      await mongoose.disconnect();
      await replSet.stop();
    },
  };
}

export async function clearUserCollections() {
  const names = [
    'users',
    'wallets',
    'orders',
    'holdings',
    'transactions',
    'watchlists',
    'chartannotations',
    'replaysessions',
    'replayorders',
    'optionpositions',
    'optionorders',
  ];
  for (const name of names) {
    const col = mongoose.connection.collections[name];
    if (col) await col.deleteMany({});
  }
}
