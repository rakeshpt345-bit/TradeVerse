import mongoose from 'mongoose';

const pointSchema = new mongoose.Schema(
  {
    time: { type: Number, required: true },
    price: { type: Number, required: true, min: 0.01 },
  },
  { _id: false }
);

const drawingSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true, maxlength: 80 },
    tool: {
      type: String,
      required: true,
      enum: ['HLINE', 'HRAY', 'TRENDLINE', 'VLINE', 'RECTANGLE'],
    },
    points: {
      type: [pointSchema],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length >= 1 && arr.length <= 2,
        message: 'Drawing must contain 1 or 2 coordinate points',
      },
    },
    color: { type: String, default: '#00B386', trim: true, maxlength: 20 },
    label: { type: String, default: '', trim: true, maxlength: 40 },
    lineWidth: { type: Number, default: 2, min: 1, max: 5 },
    timeframe: { type: String, default: '1D', trim: true, maxlength: 10 },
  },
  { _id: false }
);

const levelSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true, maxlength: 80 },
    levelType: {
      type: String,
      required: true,
      enum: ['SUPPORT', 'RESISTANCE', 'ENTRY', 'STOP_LOSS', 'TARGET'],
    },
    price: { type: Number, required: true, min: 0.01 },
    color: { type: String, default: '#00B386', trim: true, maxlength: 20 },
    label: { type: String, default: '', trim: true, maxlength: 40 },
  },
  { _id: false }
);

const chartAnnotationSchema = new mongoose.Schema(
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
      maxlength: 20,
    },
    drawings: {
      type: [drawingSchema],
      default: [],
    },
    levels: {
      type: [levelSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

chartAnnotationSchema.index({ userId: 1, symbol: 1 }, { unique: true });

chartAnnotationSchema.methods.toFrontendObject = function toFrontendObject() {
  return {
    symbol: this.symbol,
    drawings: (this.drawings || []).map((d) => ({
      id: d.id,
      tool: d.tool,
      points: (d.points || []).map((p) => ({ time: p.time, price: p.price })),
      color: d.color,
      label: d.label || '',
      lineWidth: d.lineWidth || 2,
      timeframe: d.timeframe || '1D',
    })),
    levels: (this.levels || []).map((l) => ({
      id: l.id,
      levelType: l.levelType,
      price: l.price,
      color: l.color,
      label: l.label || '',
    })),
    updatedAt: this.updatedAt ? this.updatedAt.toISOString() : new Date().toISOString(),
  };
};

const ChartAnnotation = mongoose.model('ChartAnnotation', chartAnnotationSchema);
export default ChartAnnotation;
