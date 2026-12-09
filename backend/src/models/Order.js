import mongoose from 'mongoose';
import { paiseToRupees } from '../utils/money.js';

const orderSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    stockId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Stock',
      required: false,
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
    filledQuantity: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    remainingQuantity: {
      type: Number,
      required: true,
      min: 0,
    },
    limitPricePaise: {
      type: Number,
      default: null,
    },
    averageExecutionPricePaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalValuePaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    chargesPaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    reservedAmountPaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    reservedQuantity: {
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
      required: true,
      enum: ['PENDING', 'EXECUTING', 'PARTIALLY_FILLED', 'EXECUTED', 'CANCELLED', 'REJECTED'],
      default: 'PENDING',
      index: true,
    },
    rejectionReason: {
      type: String,
      default: null,
    },
    idempotencyKey: {
      type: String,
      default: null,
    },
    executedAt: {
      type: Date,
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ status: 1, symbol: 1, exchange: 1 });
orderSchema.index(
  { userId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
  }
);

orderSchema.methods.toFrontendObject = function toFrontendObject() {
  const displayPricePaise =
    this.status === 'EXECUTED' || this.averageExecutionPricePaise > 0
      ? this.averageExecutionPricePaise
      : this.limitPricePaise || 0;

  return {
    id: this._id.toString(),
    _id: this._id.toString(),
    symbol: this.symbol,
    exchange: this.exchange,
    side: this.side,
    orderType: this.orderType,
    quantity: this.quantity,
    filledQuantity: this.filledQuantity,
    remainingQuantity: this.remainingQuantity,
    price: paiseToRupees(displayPricePaise),
    limitPrice: this.limitPricePaise ? paiseToRupees(this.limitPricePaise) : null,
    totalValue: paiseToRupees(this.totalValuePaise),
    charges: paiseToRupees(this.chargesPaise),
    realizedPnL: paiseToRupees(this.realizedPnLPaise),
    status: this.status,
    rejectionReason: this.rejectionReason,
    timestamp: (this.executedAt || this.createdAt || new Date()).toISOString(),
    createdAt: this.createdAt?.toISOString(),
    updatedAt: this.updatedAt?.toISOString(),
    executedAt: this.executedAt ? this.executedAt.toISOString() : null,
  };
};

const Order = mongoose.model('Order', orderSchema);
export default Order;
