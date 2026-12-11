import mongoose from 'mongoose';

const stockSchema = new mongoose.Schema(
  {
    symbol: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    companyName: {
      type: String,
      required: true,
      trim: true,
    },
    exchange: {
      type: String,
      required: true,
      enum: ['NSE', 'BSE'],
    },
    ISIN: {
      type: String,
      required: true,
      trim: true,
    },
    sector: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    currentPricePaise: {
      type: Number,
      required: true,
      min: 1,
    },
    previousClosePaise: {
      type: Number,
      required: true,
      min: 1,
    },
    openPaise: {
      type: Number,
      required: true,
      min: 1,
    },
    highPaise: {
      type: Number,
      required: true,
      min: 1,
    },
    lowPaise: {
      type: Number,
      required: true,
      min: 1,
    },
    volume: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    marketCap: {
      type: String,
      default: '—',
    },
    peRatio: {
      type: Number,
      default: 0,
    },
    badgeBg: {
      type: String,
      default: '#10b981',
    },
    shortCode: {
      type: String,
      default: '',
    },
    marketStatus: {
      type: String,
      enum: ['OPEN', 'CLOSED'],
      default: 'OPEN',
    },
    dataSource: {
      type: String,
      enum: ['SIMULATED', 'AUTHORIZED'],
      default: 'SIMULATED',
    },
    sourceType: {
      type: String,
      enum: ['SYNTHETIC_SAMPLE'],
      default: 'SYNTHETIC_SAMPLE',
    },
    lastUpdated: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

stockSchema.index({ symbol: 1, exchange: 1 }, { unique: true });

const Stock = mongoose.model('Stock', stockSchema);
export default Stock;
