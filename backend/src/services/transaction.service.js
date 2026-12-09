import Transaction from '../models/Transaction.js';
import Wallet from '../models/Wallet.js';

export async function getTradeTransactionsForUser(userId) {
  const wallet = await Wallet.findOne({ userId }).lean();
  const filter = {
    userId,
    type: { $in: ['BUY', 'SELL'] },
  };
  if (wallet?.lastResetAt) {
    filter.createdAt = { $gt: wallet.lastResetAt };
  }

  const docs = await Transaction.find(filter).sort({ createdAt: -1 }).limit(200);
  return docs.map((doc) => doc.toFrontendObject());
}

export async function getAllWalletTransactionsForUser(userId) {
  const docs = await Transaction.find({ userId }).sort({ createdAt: -1 }).limit(200);
  return docs.map((doc) => doc.toFrontendObject());
}
