import mongoose from 'mongoose';
import { paiseToRupees } from '../utils/money.js';

const transactionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      default: null,
    },
    type: {
      type: String,
      required: true,
      enum: ['BUY', 'SELL', 'OPTION_BUY', 'OPTION_SELL', 'INITIAL_CAPITAL', 'RESET'],
    },
    symbol: {
      type: String,
      uppercase: true,
      trim: true,
      default: null,
    },
    exchange: {
      type: String,
      enum: ['NSE', 'BSE', null],
      default: null,
    },
    quantity: {
      type: Number,
      default: 0,
      min: 0,
    },
    pricePaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalAmountPaise: {
      type: Number,
      required: true,
      min: 0,
    },
    chargesPaise: {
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
    description: {
      type: String,
      required: true,
      trim: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

transactionSchema.index({ userId: 1, createdAt: -1 });

// Enforce ledger immutability against accidental updates
transactionSchema.pre(['updateOne', 'findOneAndUpdate', 'updateMany'], function blockMutation() {
  throw new Error('Transactions are immutable ledger records and cannot be modified.');
});

transactionSchema.methods.toFrontendObject = function toFrontendObject() {
  const grossPaise = this.pricePaise * (this.quantity || 0);
  return {
    id: this._id.toString(),
    orderId: this.orderId ? this.orderId.toString() : null,
    type: this.type,
    side: this.type === 'BUY' || this.type === 'SELL' ? this.type : null,
    symbol: this.symbol,
    exchange: this.exchange,
    quantity: this.quantity,
    price: paiseToRupees(this.pricePaise),
    grossValue: paiseToRupees(grossPaise || this.totalAmountPaise),
    charges: paiseToRupees(this.chargesPaise),
    netAmount: paiseToRupees(this.totalAmountPaise),
    realizedPnL: paiseToRupees(this.realizedPnLPaise),
    description: this.description,
    timestamp: (this.createdAt || new Date()).toISOString(),
  };
};

const Transaction = mongoose.model('Transaction', transactionSchema);
export default Transaction;
