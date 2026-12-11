import mongoose from 'mongoose';
import { getEnv } from '../config/environment.js';
import Holding from '../models/Holding.js';
import OptionOrder from '../models/OptionOrder.js';
import OptionPosition from '../models/OptionPosition.js';
import Order from '../models/Order.js';
import Transaction from '../models/Transaction.js';
import Wallet from '../models/Wallet.js';
import { ApiError } from '../utils/ApiError.js';
import { rupeesToPaise } from '../utils/money.js';

export async function getWalletByUserId(userId, session = null) {
  const query = Wallet.findOne({ userId });
  if (session) query.session(session);
  const wallet = await query;
  if (!wallet) {
    throw new ApiError(404, 'Virtual wallet not found for user.', 'WALLET_NOT_FOUND');
  }
  return wallet;
}

export async function syncWalletInvestedAmount(userId, session = null) {
  const holdingQuery = Holding.find({ userId });
  const optQuery = OptionPosition.find({ userId, quantity: { $gt: 0 } });
  if (session) {
    holdingQuery.session(session);
    optQuery.session(session);
  }
  const [holdings, optionPositions] = await Promise.all([holdingQuery, optQuery]);

  const investedAmountPaise =
    holdings.reduce((sum, h) => sum + (h.totalCostBasisPaise || 0), 0) +
    optionPositions.reduce((sum, p) => sum + (p.totalCostBasisPaise || 0), 0);

  await Wallet.updateOne(
    { userId },
    { $set: { investedAmountPaise } },
    session ? { session } : {}
  );

  return investedAmountPaise;
}

/**
 * Atomically resets a user's virtual paper trading account:
 * - Restores available virtual balance to ₹10,00,000
 * - Clears reserved balance, invested amount, and realized P&L
 * - Deletes open holdings, equity orders, and synthetic options positions/orders
 * - Appends an immutable RESET ledger entry and updates lastResetAt on Wallet
 */
export async function resetVirtualWallet(userId) {
  const initialBalancePaise = rupeesToPaise(getEnv().VIRTUAL_INITIAL_BALANCE);
  const resetTimestamp = new Date();

  const session = await mongoose.startSession();
  try {
    let updatedWallet = null;

    await session.withTransaction(async () => {
      const wallet = await Wallet.findOne({ userId }).session(session);
      if (!wallet) {
        throw new ApiError(404, 'Virtual wallet not found.', 'WALLET_NOT_FOUND');
      }

      // Cancel/clear holdings, stock orders, and options positions/orders atomically
      await Holding.deleteMany({ userId }).session(session);
      await Order.deleteMany({ userId }).session(session);
      await OptionPosition.deleteMany({ userId }).session(session);
      await OptionOrder.deleteMany({ userId }).session(session);

      wallet.availableBalancePaise = initialBalancePaise;
      wallet.reservedBalancePaise = 0;
      wallet.investedAmountPaise = 0;
      wallet.realizedPnLPaise = 0;
      wallet.lastResetAt = resetTimestamp;
      await wallet.save({ session });

      await Transaction.create(
        [
          {
            userId,
            type: 'RESET',
            totalAmountPaise: initialBalancePaise,
            chargesPaise: 0,
            realizedPnLPaise: 0,
            description: 'Virtual paper-trading account reset to ₹10,00,000',
          },
        ],
        { session }
      );

      updatedWallet = wallet;
    });

    return {
      wallet: updatedWallet.toFrontendObject(),
      holdings: [],
      orders: [],
      transactions: [],
    };
  } finally {
    await session.endSession();
  }
}
