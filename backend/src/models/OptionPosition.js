import mongoose from 'mongoose';
import { paiseToRupees } from '../utils/money.js';

const optionPositionSchema = new mongoose.Schema(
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
    lotSize: {
      type: Number,
      required: true,
      min: 1,
    },
    totalBoughtQuantity: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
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
    status: {
      type: String,
      enum: ['OPEN', 'CLOSED'],
      default: 'OPEN',
      index: true,
    },
  },
  { timestamps: true }
);

optionPositionSchema.index({ userId: 1, contractSymbol: 1 }, { unique: true });
optionPositionSchema.index({ userId: 1, status: 1 });

optionPositionSchema.methods.toFrontendObject = function toFrontendObject(liveQuote = null) {
  const avgPrice = paiseToRupees(this.averageBuyPricePaise);
  const latestBid = liveQuote?.bid ?? avgPrice;
  const latestAsk = liveQuote?.ask ?? avgPrice;
  const latestLtp = liveQuote?.ltp ?? avgPrice;
  // Long option position executable exit value uses current BID
  const executableExitPrice = this.quantity > 0 ? latestBid : 0;
  const currentMarketValue = Number((executableExitPrice * this.quantity).toFixed(2));
  const invested = paiseToRupees(this.totalCostBasisPaise);
  const realizedPnL = paiseToRupees(this.realizedPnLPaise);
  const unrealizedPnL =
    this.quantity > 0 ? Number((currentMarketValue - invested).toFixed(2)) : 0;
  const totalPnL = Number((realizedPnL + unrealizedPnL).toFixed(2));
  const unrealizedPnLPercent =
    invested > 0 && this.quantity > 0
      ? Number(((unrealizedPnL / invested) * 100).toFixed(2))
      : 0;

  return {
    id: this._id.toString(),
    userId: this.userId.toString(),
    underlying: this.underlying,
    exchange: this.exchange || (this.underlying === 'SENSEX' ? 'BSE' : 'NSE'),
    contractSymbol: this.contractSymbol,
    expiryDate: this.expiryDate,
    strikePrice: this.strikePrice,
    optionType: this.optionType,
    lotSize: this.lotSize,
    lots: this.lotSize > 0 ? Number((this.quantity / this.lotSize).toFixed(2)) : 0,
    totalBoughtQuantity: this.totalBoughtQuantity || this.quantity,
    remainingQuantity: this.quantity,
    quantity: this.quantity,
    reservedQuantity: this.reservedQuantity,
    availableQuantity: Math.max(0, this.quantity - this.reservedQuantity),
    avgPrice,
    latestBid,
    latestAsk,
    latestLtp,
    executableExitPrice,
    currentPrice: executableExitPrice || latestLtp,
    invested,
    currentValue: currentMarketValue,
    currentMarketValue,
    unrealizedPnL,
    unrealizedPnLPercent,
    realizedPnL,
    totalPnL,
    status: this.quantity > 0 ? 'OPEN' : 'CLOSED',
    greeks: liveQuote
      ? {
          delta: liveQuote.delta,
          gamma: liveQuote.gamma,
          theta: liveQuote.theta,
          vega: liveQuote.vega,
          iv: liveQuote.iv,
        }
      : null,
    quoteTimestamp: liveQuote?.timestamp || null,
    source: 'SIMULATED',
    sourceType: 'SYNTHETIC_MODEL',
  };
};

const OptionPosition = mongoose.model('OptionPosition', optionPositionSchema);
export default OptionPosition;
