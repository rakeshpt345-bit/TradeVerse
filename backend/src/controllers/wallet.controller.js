import * as transactionService from '../services/transaction.service.js';
import * as walletService from '../services/wallet.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getWallet = asyncHandler(async (req, res) => {
  const wallet = await walletService.getWalletByUserId(req.user._id);
  return res.status(200).json({
    wallet: wallet.toFrontendObject(),
    source: 'SIMULATED',
    timestamp: new Date().toISOString(),
  });
});

export const resetWallet = asyncHandler(async (req, res) => {
  const result = await walletService.resetVirtualWallet(req.user._id);
  return res.status(200).json({
    ...result,
    source: 'SIMULATED',
    timestamp: new Date().toISOString(),
  });
});

export const getWalletTransactions = asyncHandler(async (req, res) => {
  const transactions = await transactionService.getAllWalletTransactionsForUser(
    req.user._id
  );
  return res.status(200).json({
    transactions,
    source: 'SIMULATED',
    timestamp: new Date().toISOString(),
  });
});

export const getTradeTransactions = asyncHandler(async (req, res) => {
  const transactions = await transactionService.getTradeTransactionsForUser(
    req.user._id
  );
  return res.status(200).json({
    transactions,
    source: 'SIMULATED',
    timestamp: new Date().toISOString(),
  });
});
