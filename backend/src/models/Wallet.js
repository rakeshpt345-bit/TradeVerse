import mongoose from 'mongoose';
import { paiseToRupees } from '../utils/money.js';

const walletSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    initialBalancePaise: {
      type: Number,
      required: true,
      min: 0,
    },
    availableBalancePaise: {
      type: Number,
      required: true,
      min: 0,
    },
    reservedBalancePaise: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    investedAmountPaise: {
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
    capitalGranted: {
      type: Boolean,
      required: true,
      default: true,
    },
    currency: {
      type: String,
      default: 'INR',
      enum: ['INR'],
    },
    lastResetAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

walletSchema.methods.toFrontendObject = function toFrontendObject() {
  return {
    initialBalance: paiseToRupees(this.initialBalancePaise),
    availableBalance: paiseToRupees(this.availableBalancePaise),
    reservedBalance: paiseToRupees(this.reservedBalancePaise),
    investedAmount: paiseToRupees(this.investedAmountPaise),
    realizedPnL: paiseToRupees(this.realizedPnLPaise),
    currency: this.currency,
    capitalGranted: this.capitalGranted,
  };
};

const Wallet = mongoose.model('Wallet', walletSchema);
export default Wallet;
