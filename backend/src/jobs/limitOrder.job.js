import {
  expireStaleOptionOrders,
  getOptionsAccountState,
  matchPendingOptionLimitOrders,
} from '../market-data/execution/virtualOptionsService.js';
import OptionPosition from '../models/OptionPosition.js';
import { getPortfolioForUser } from '../services/portfolio.service.js';
import { matchPendingLimitOrders } from '../services/trading.service.js';
import { getWalletByUserId } from '../services/wallet.service.js';
import {
  emitPrivateOptionsOrderUpdate,
  emitPrivateOptionsPositionUpdate,
  emitPrivateOrderUpdate,
  emitPrivatePortfolioUpdate,
} from '../sockets/market.socket.js';
import { getIO } from '../sockets/socket.js';
import { logger } from '../utils/logger.js';

let matchingInProgress = false;

export async function runLimitOrderMatchingCycle() {
  if (matchingInProgress) return [];
  matchingInProgress = true;
  try {
    const [matched, matchedOptions, expiredOptions] = await Promise.all([
      matchPendingLimitOrders(),
      matchPendingOptionLimitOrders(),
      expireStaleOptionOrders(),
    ]);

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

    const updatedOptionUsers = new Set();
    for (const entry of [...matchedOptions, ...expiredOptions]) {
      emitPrivateOptionsOrderUpdate(entry.userId, { order: entry.order });
      if (entry.state) {
        emitPrivateOptionsPositionUpdate(entry.userId, entry.state);
      } else {
        updatedOptionUsers.add(entry.userId);
      }
    }

    // Push live private option position valuation to connected holders
    if (getIO()) {
      const openHolders = await OptionPosition.distinct('userId', {
        status: 'OPEN',
        quantity: { $gt: 0 },
      });
      for (const uid of openHolders) {
        const idStr = uid.toString();
        if (!updatedOptionUsers.has(idStr) && !matchedOptions.some((e) => e.userId === idStr)) {
          updatedOptionUsers.add(idStr);
        }
      }
      for (const uid of updatedOptionUsers) {
        try {
          const state = await getOptionsAccountState(uid);
          emitPrivateOptionsPositionUpdate(uid, state);
        } catch {
          // Non-fatal valuation push error
        }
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
