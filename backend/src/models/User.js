import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    password: {
      type: String,
      required: true,
      select: false,
    },
    experienceLevel: {
      type: String,
      enum: ['Beginner Learner', 'Intermediate Learner', 'Strategy Practitioner'],
      default: 'Beginner Learner',
    },
    preferredExchange: {
      type: String,
      enum: ['NSE', 'BSE'],
      default: 'NSE',
    },
    defaultOrderType: {
      type: String,
      enum: ['MARKET', 'LIMIT'],
      default: 'MARKET',
    },
    notificationsEnabled: {
      type: Boolean,
      default: true,
    },
    tokenVersion: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

userSchema.methods.toSafeObject = function toSafeObject() {
  const initials = String(this.name || 'U')
    .trim()
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return {
    id: this._id.toString(),
    name: this.name,
    initials,
    email: this.email,
    experienceLevel: this.experienceLevel,
    joinedDate: (this.createdAt || new Date()).toISOString().slice(0, 10),
    preferredExchange: this.preferredExchange,
    defaultOrderType: this.defaultOrderType,
    notificationsEnabled: this.notificationsEnabled,
  };
};

const User = mongoose.model('User', userSchema);
export default User;
