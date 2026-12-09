import mongoose from 'mongoose';
import { createHoldingKey, paiseToRupees } from '../utils/money.js';

const holdingSchema = new mongoose.Schema(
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
      required: true,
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
    companyName: {
      type: String,
      required: true,
      trim: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 0,
    },
    reservedQuantity: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    averageBuyPricePaise: {
      type: Number,
      required: true,
      min: 0,
    },
    totalCostBasisPaise: {
      type: Number,
      required: true,
      min: 0,
    },
    realizedPnLPaise: {
      type: Number,
      required: true,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

holdingSchema.index({ userId: 1, symbol: 1, exchange: 1 }, { unique: true });

holdingSchema.methods.toFrontendObject = function toFrontendObject(stockDoc = null) {
  const currentPricePaise = stockDoc?.currentPricePaise ?? this.averageBuyPricePaise;
  const currentValuePaise = currentPricePaise * this.quantity;
  const unrealizedPnLPaise = currentValuePaise - this.totalCostBasisPaise;
  const unrealizedPnLPercent =
    this.totalCostBasisPaise > 0
      ? Number(((unrealizedPnLPaise / this.totalCostBasisPaise) * 100).toFixed(2))
      : 0;

  return {
    key: createHoldingKey(this.symbol, this.exchange),
    symbol: this.symbol,
    exchange: this.exchange,
    name: this.companyName,
    quantity: this.quantity,
    reservedQuantity: this.reservedQuantity,
    availableQuantity: Math.max(0, this.quantity - this.reservedQuantity),
    avgPrice: paiseToRupees(this.averageBuyPricePaise),
    currentPrice: paiseToRupees(currentPricePaise),
    invested: paiseToRupees(this.totalCostBasisPaise),
    currentValue: paiseToRupees(currentValuePaise),
    unrealizedPnL: paiseToRupees(unrealizedPnLPaise),
    unrealizedPnLPercent,
    realizedPnL: paiseToRupees(this.realizedPnLPaise),
    sector: stockDoc?.sector || 'Equity',
    badgeBg: stockDoc?.badgeBg || '#10b981',
    shortCode: stockDoc?.shortCode || this.symbol.slice(0, 3),
  };
};

const Holding = mongoose.model('Holding', holdingSchema);
export default Holding;
