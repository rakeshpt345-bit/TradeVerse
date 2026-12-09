import { matchPendingLimitOrders } from '../services/trading.service.js';
import { getPortfolioForUser } from '../services/portfolio.service.js';
import { getWalletByUserId } from '../services/wallet.service.js';
import { emitPrivateOrderUpdate, emitPrivatePortfolioUpdate } from '../sockets/market.socket.js';
import { logger } from '../utils/logger.js';

let matchingInProgress = false;

export async function runLimitOrderMatchingCycle() {
  if (matchingInProgress) return [];
  matchingInProgress = true;
  try {
    const matched = await matchPendingLimitOrders();
    for (const entry of matched) {
      emitPrivateOrderUpdate(entry.userId, { order: entry.order });
      try {
        const [walletDoc, portfolioData] = await Promise.all([
          getWalletByUserId(entry.userId),
          getPortfolioForUser(entry.userId),
        ]);
        emitPrivatePortfolioUpdate(entry.userId, {
          wallet: walletDoc.toFrontendObject(),
          holdings: portfolioData.holdings,
        });
      } catch {
        // Non-fatal socket notification failure
      }
    }
    return matched;
  } catch (err) {
    logger.error('Limit order matching error', { message: err.message });
    return [];
  } finally {
    matchingInProgress = false;
  }
}
