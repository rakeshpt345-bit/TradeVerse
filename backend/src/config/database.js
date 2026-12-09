import mongoose from 'mongoose';
import { getEnv } from './environment.js';
import { logger } from '../utils/logger.js';

export async function connectDatabase(uriOverride) {
  const uri = uriOverride || getEnv().MONGODB_URI;
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  logger.info('Connected to MongoDB');
  return mongoose.connection;
}

export async function disconnectDatabase() {
  await mongoose.disconnect();
  logger.info('Disconnected from MongoDB');
}
