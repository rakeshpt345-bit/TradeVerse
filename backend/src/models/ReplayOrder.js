import mongoose from 'mongoose';
import { paiseToRupees } from '../utils/money.js';

const replayOrderSchema = new mongoose.Schema(
  {
    replaySessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ReplaySession',
      required: true,
      index: true,
    },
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
    side: {
      type: String,
      required: true,
      enum: ['BUY', 'SELL'],
    },
    orderType: {
      type: String,
      required: true,
      enum: ['MARKET', 'LIMIT'],
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    limitPricePaise: {
      type: Number,
      default: null,
    },
    executionPricePaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalValuePaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    reservedAmountPaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    realizedPnLPaise: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ['PENDING', 'EXECUTED', 'CANCELLED', 'REJECTED'],
      default: 'PENDING',
      index: true,
    },
    rejectionReason: {
      type: String,
      default: null,
    },
    executedAtCandleIndex: {
      type: Number,
      default: null,
    },
    executedAtTimestamp: {
      type: Date,
      default: null,
    },
    idempotencyKey: {
      type: String,
      default: null,
    },
  },
  { timestamps: true }
);

replayOrderSchema.index(
  { replaySessionId: 1, userId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
  }
);

replayOrderSchema.methods.toFrontendObject = function toFrontendObject() {
  return {
    id: this._id.toString(),
    replaySessionId: this.replaySessionId.toString(),
    symbol: this.symbol,
    exchange: this.exchange,
    side: this.side,
    orderType: this.orderType,
    quantity: this.quantity,
    limitPrice: this.limitPricePaise !== null ? paiseToRupees(this.limitPricePaise) : null,
    executionPrice: paiseToRupees(this.executionPricePaise),
    totalValue: paiseToRupees(this.totalValuePaise),
    realizedPnL: paiseToRupees(this.realizedPnLPaise),
    status: this.status,
    rejectionReason: this.rejectionReason,
    executedAtCandleIndex: this.executedAtCandleIndex,
    executedAtTimestamp: this.executedAtTimestamp
      ? this.executedAtTimestamp.toISOString()
      : null,
    createdAt: this.createdAt ? this.createdAt.toISOString() : null,
    source: 'SIMULATED',
    sourceType: 'SYNTHETIC_SAMPLE',
  };
};

const ReplayOrder = mongoose.model('ReplayOrder', replayOrderSchema);
export default ReplayOrder;
