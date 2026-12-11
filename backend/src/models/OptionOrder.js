import mongoose from 'mongoose';
import { paiseToRupees } from '../utils/money.js';

export const OPTION_ORDER_STATUSES = [
  'PENDING',
  'TRIGGERED',
  'PARTIALLY_FILLED',
  'FILLED',
  'EXECUTED', // legacy alias compatibility
  'CANCELLED',
  'REJECTED',
  'EXPIRED',
];

export const ACTIVE_OPTION_ORDER_STATUSES = [
  'PENDING',
  'TRIGGERED',
  'PARTIALLY_FILLED',
];

const optionOrderSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    underlying: {
      type: String,
      required: true,
      enum: ['NIFTY50', 'BANKNIFTY', 'SENSEX'],
    },
    exchange: {
      type: String,
      enum: ['NSE', 'BSE'],
      default: 'NSE',
    },
    contractSymbol: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    expiryDate: {
      type: String,
      required: true,
    },
    strikePrice: {
      type: Number,
      required: true,
      min: 1,
    },
    optionType: {
      type: String,
      required: true,
      enum: ['CE', 'PE'],
    },
    side: {
      type: String,
      required: true,
      enum: ['BUY', 'SELL'],
    },
    orderType: {
      type: String,
      required: true,
      enum: ['MARKET', 'LIMIT', 'STOP_LOSS', 'STOP_LIMIT', 'TARGET'],
    },
    lots: {
      type: Number,
      required: false,
      default: 0,
      min: 0,
    },
    lotSize: {
      type: Number,
      required: true,
      min: 1,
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
      default: 0,
      min: 0,
    },
    limitPricePaise: {
      type: Number,
      default: null,
    },
    triggerPricePaise: {
      type: Number,
      default: null,
    },
    triggeredAt: {
      type: Date,
      default: null,
    },
    triggeredBidPaise: {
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
      enum: OPTION_ORDER_STATUSES,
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
    modifiedAt: {
      type: Date,
      default: null,
    },
    expiredAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

optionOrderSchema.index(
  { userId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
  }
);
optionOrderSchema.index({ userId: 1, status: 1, createdAt: -1 });
optionOrderSchema.index({ status: 1, orderType: 1, contractSymbol: 1 });

optionOrderSchema.methods.toFrontendObject = function toFrontendObject() {
  return {
    id: this._id.toString(),
    userId: this.userId.toString(),
    underlying: this.underlying,
    exchange: this.exchange || (this.underlying === 'SENSEX' ? 'BSE' : 'NSE'),
    contractSymbol: this.contractSymbol,
    expiryDate: this.expiryDate,
    strikePrice: this.strikePrice,
    optionType: this.optionType,
    side: this.side,
    orderType: this.orderType,
    lots: this.lots || Number((this.quantity / Math.max(1, this.lotSize)).toFixed(2)),
    lotSize: this.lotSize,
    quantity: this.quantity,
    filledQuantity: this.filledQuantity ?? (this.status === 'FILLED' || this.status === 'EXECUTED' ? this.quantity : 0),
    remainingQuantity: this.remainingQuantity ?? 0,
    limitPrice: this.limitPricePaise !== null ? paiseToRupees(this.limitPricePaise) : null,
    triggerPrice: this.triggerPricePaise !== null ? paiseToRupees(this.triggerPricePaise) : null,
    triggeredAt: this.triggeredAt ? this.triggeredAt.toISOString() : null,
    triggeredBid: this.triggeredBidPaise !== null ? paiseToRupees(this.triggeredBidPaise) : null,
    price: paiseToRupees(this.executionPricePaise),
    executionPrice: paiseToRupees(this.executionPricePaise),
    totalValue: paiseToRupees(this.totalValuePaise),
    charges: paiseToRupees(this.chargesPaise),
    realizedPnL: paiseToRupees(this.realizedPnLPaise),
    status: this.status,
    rejectionReason: this.rejectionReason,
    executedAt: this.executedAt ? this.executedAt.toISOString() : null,
    modifiedAt: this.modifiedAt ? this.modifiedAt.toISOString() : null,
    expiredAt: this.expiredAt ? this.expiredAt.toISOString() : null,
    createdAt: this.createdAt ? this.createdAt.toISOString() : null,
    source: 'SIMULATED',
    sourceType: 'SYNTHETIC_MODEL',
  };
};

const OptionOrder = mongoose.model('OptionOrder', optionOrderSchema);
export default OptionOrder;
