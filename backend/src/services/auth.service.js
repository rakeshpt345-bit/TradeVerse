import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { getEnv } from '../config/environment.js';
import Transaction from '../models/Transaction.js';
import User from '../models/User.js';
import Wallet from '../models/Wallet.js';
import { ApiError } from '../utils/ApiError.js';
import { rupeesToPaise } from '../utils/money.js';

function signJwtForUser(user) {
  const env = getEnv();
  return jwt.sign(
    {
      sub: user._id.toString(),
      tokenVersion: user.tokenVersion,
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN }
  );
}

export async function registerUser({ name, email, password, experienceLevel }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const initialBalancePaise = rupeesToPaise(getEnv().VIRTUAL_INITIAL_BALANCE);
  const passwordHash = await bcrypt.hash(password, 10);

  const session = await mongoose.startSession();
  try {
    let createdUser = null;

    await session.withTransaction(async () => {
      const existing = await User.findOne({ email: normalizedEmail }).session(session);
      if (existing) {
        throw new ApiError(
          409,
          'An account with this email already exists.',
          'EMAIL_EXISTS'
        );
      }

      const [user] = await User.create(
        [
          {
            name: name.trim(),
            email: normalizedEmail,
            password: passwordHash,
            experienceLevel: experienceLevel || 'Beginner Learner',
          },
        ],
        { session }
      );

      await Wallet.create(
        [
          {
            userId: user._id,
            initialBalancePaise,
            availableBalancePaise: initialBalancePaise,
            reservedBalancePaise: 0,
            investedAmountPaise: 0,
            realizedPnLPaise: 0,
            capitalGranted: true,
            currency: 'INR',
          },
        ],
        { session }
      );

      await Transaction.create(
        [
          {
            userId: user._id,
            type: 'INITIAL_CAPITAL',
            totalAmountPaise: initialBalancePaise,
            chargesPaise: 0,
            realizedPnLPaise: 0,
            description: 'Initial ₹10,00,000 virtual paper-trading capital granted',
          },
        ],
        { session }
      );

      createdUser = user;
    });

    const token = signJwtForUser(createdUser);
    return {
      user: createdUser.toSafeObject(),
      token,
    };
  } finally {
    await session.endSession();
  }
}

export async function loginUser({ email, password }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select('+password');
  if (!user) {
    throw new ApiError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) {
    throw new ApiError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  const token = signJwtForUser(user);
  return {
    user: user.toSafeObject(),
    token,
  };
}

export async function logoutUser(userId) {
  await User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } });
  return { message: 'Logged out successfully.' };
}

export async function getUserProfile(userId) {
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, 'User not found.', 'USER_NOT_FOUND');
  }
  return user.toSafeObject();
}

export async function updateUserProfile(userId, updates) {
  const allowedFields = [
    'name',
    'experienceLevel',
    'preferredExchange',
    'defaultOrderType',
    'notificationsEnabled',
  ];

  const sanitizedUpdates = {};
  for (const field of allowedFields) {
    if (updates[field] !== undefined) {
      sanitizedUpdates[field] = updates[field];
    }
  }

  const updated = await User.findByIdAndUpdate(
    userId,
    { $set: sanitizedUpdates },
    { new: true, runValidators: true }
  );

  if (!updated) {
    throw new ApiError(404, 'User not found.', 'USER_NOT_FOUND');
  }

  return updated.toSafeObject();
}
