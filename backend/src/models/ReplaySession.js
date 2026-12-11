import mongoose from 'mongoose';
import { paiseToRupees } from '../utils/money.js';

const replayPositionSchema = new mongoose.Schema(
  {
    symbol: { type: String, required: true, uppercase: true, trim: true },
    exchange: { type: String, required: true, enum: ['NSE', 'BSE'], default: 'NSE' },
    quantity: { type: Number, required: true, min: 0 },
    averageBuyPricePaise: { type: Number, required: true, min: 0 },
    totalCostBasisPaise: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const replaySessionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    symbol: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    exchange: {
      type: String,
      enum: ['NSE', 'BSE'],
      default: 'NSE',
    },
    instrumentKind: {
      type: String,
      enum: ['STOCK', 'INDEX'],
      default: 'STOCK',
    },
    timeframe: {
      type: String,
      enum: ['1m', '5m', '15m', '30m', '1h', '1D'],
      default: '5m',
    },
    seed: {
      type: String,
      required: true,
    },
    anchorPriceRupees: {
      type: Number,
      required: true,
      min: 1,
    },
    anchorTimeMs: {
      type: Number,
      required: true,
    },
    totalCandles: {
      type: Number,
      required: true,
      default: 60,
      min: 10,
      max: 200,
    },
    currentIndex: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    speed: {
      type: Number,
      enum: [1, 2, 5, 10],
      default: 1,
    },
    status: {
      type: String,
      enum: ['READY', 'PLAYING', 'PAUSED', 'COMPLETED'],
      default: 'READY',
      index: true,
    },
    initialBalancePaise: {
      type: Number,
      required: true,
      default: 100000000,
      min: 0,
    },
    availableBalancePaise: {
      type: Number,
      required: true,
      default: 100000000,
      min: 0,
    },
    reservedBalancePaise: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    realizedPnLPaise: {
      type: Number,
      required: true,
      default: 0,
    },
    positions: {
      type: [replayPositionSchema],
      default: [],
    },
  },
  { timestamps: true }
);

replaySessionSchema.index({ userId: 1, createdAt: -1 });

replaySessionSchema.methods.toSafeSummary = function toSafeSummary(currentCandle = null) {
  const currentPriceRupees = currentCandle?.close ?? this.anchorPriceRupees;
  const positions = (this.positions || []).map((pos) => {
    const avgPrice = paiseToRupees(pos.averageBuyPricePaise);
    const invested = paiseToRupees(pos.totalCostBasisPaise);
    const currentValue = Number((currentPriceRupees * pos.quantity).toFixed(2));
    const unrealizedPnL = Number((currentValue - invested).toFixed(2));
    return {
      symbol: pos.symbol,
      exchange: pos.exchange,
      quantity: pos.quantity,
      avgPrice,
      currentPrice: currentPriceRupees,
      invested,
      currentValue,
      unrealizedPnL,
    };
  });

  const totalUnrealizedPnL = positions.reduce((sum, p) => sum + p.unrealizedPnL, 0);
  const holdingsValue = positions.reduce((sum, p) => sum + p.currentValue, 0);
  const availableBalance = paiseToRupees(this.availableBalancePaise);
  const reservedBalance = paiseToRupees(this.reservedBalancePaise || 0);
  const realizedPnL = paiseToRupees(this.realizedPnLPaise);
  const initialBalance = paiseToRupees(this.initialBalancePaise);

  return {
    id: this._id.toString(),
    title: this.title,
    symbol: this.symbol,
    exchange: this.exchange,
    instrumentKind: this.instrumentKind,
    timeframe: this.timeframe,
    status: this.status,
    speed: this.speed,
    currentIndex: this.currentIndex,
    totalCandles: this.totalCandles,
    progressPercent: Number(
      (((this.currentIndex + 1) / Math.max(1, this.totalCandles)) * 100).toFixed(1)
    ),
    currentTimestamp: currentCandle
      ? new Date(currentCandle.time * 1000).toISOString()
      : null,
    currentPrice: currentPriceRupees,
    wallet: {
      initialBalance,
      availableBalance,
      reservedBalance,
      realizedPnL,
      unrealizedPnL: Number(totalUnrealizedPnL.toFixed(2)),
      equity: Number((availableBalance + reservedBalance + holdingsValue).toFixed(2)),
      isolatedFromMainPortfolio: true,
    },
    positions,
    source: 'SIMULATED',
    sourceType: 'SYNTHETIC_SAMPLE',
    dataMode: 'SIMULATED',
    simulationLabel: 'SYNTHETIC REPLAY DATA',
  };
};

const ReplaySession = mongoose.model('ReplaySession', replaySessionSchema);
export default ReplaySession;
