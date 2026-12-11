import { getEnv } from '../config/environment.js';
import { updateReplayPlayback } from '../market-data/replay/replaySessionService.js';
import ReplaySession from '../models/ReplaySession.js';
import { emitReplayStatus, emitReplayTick } from '../sockets/market.socket.js';
import { logger } from '../utils/logger.js';

const lastAdvanceMs = new Map();
let replayTimer = null;
let replayCycleRunning = false;

function getIntervalForSpeed(speed = 1) {
  switch (Number(speed)) {
    case 10:
      return 250;
    case 5:
      return 500;
    case 2:
      return 1250;
    default:
      return 2500;
  }
}

export async function runReplayTickCycle({ force = false } = {}) {
  if (replayCycleRunning) return 0;
  replayCycleRunning = true;
  try {
    const activeSessions = await ReplaySession.find({ status: 'PLAYING' })
      .select('_id userId speed currentIndex totalCandles')
      .lean();

    const now = Date.now();
    let steppedCount = 0;

    for (const s of activeSessions) {
      const sid = s._id.toString();
      const prev = lastAdvanceMs.get(sid) || 0;
      const minWait = getIntervalForSpeed(s.speed);

      if (!force && now - prev < minWait) {
        continue;
      }

      lastAdvanceMs.set(sid, now);
      try {
        const updated = await updateReplayPlayback(s.userId, sid, 'STEP');
        emitReplayTick(s.userId.toString(), updated);
        emitReplayStatus(s.userId.toString(), updated.session);
        steppedCount += 1;
      } catch (err) {
        logger.error('Replay scheduler step error', { sessionId: sid, message: err.message });
      }
    }

    return steppedCount;
  } finally {
    replayCycleRunning = false;
  }
}

export function startReplaySimulationJob() {
  if (replayTimer) return;
  const env = getEnv();
  if (env.NODE_ENV === 'test') return;

  replayTimer = setInterval(() => {
    runReplayTickCycle().catch((err) => {
      logger.error('Replay scheduler loop failed', { message: err.message });
    });
  }, 250);
}

export function stopReplaySimulationJob() {
  if (replayTimer) {
    clearInterval(replayTimer);
    replayTimer = null;
  }
  lastAdvanceMs.clear();
}
