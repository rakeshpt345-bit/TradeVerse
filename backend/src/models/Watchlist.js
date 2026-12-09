import mongoose from 'mongoose';
import { createHoldingKey } from '../utils/money.js';

const watchlistSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    symbol: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    exchange: {
      type: String,
      required: true,
      enum: ['NSE', 'BSE'],
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

watchlistSchema.index({ userId: 1, symbol: 1, exchange: 1 }, { unique: true });

watchlistSchema.methods.toFrontendObject = function toFrontendObject() {
  return {
    key: createHoldingKey(this.symbol, this.exchange),
    symbol: this.symbol,
    exchange: this.exchange,
  };
};

const Watchlist = mongoose.model('Watchlist', watchlistSchema);
export default Watchlist;
