import { updateReplayPlayback } from '../market-data/replay/replaySessionService.js';
import { getIO } from './socket.js';

const SYMBOL_REGEX = /^[A-Z0-9._&-]{1,24}$/;

function sanitizeChannel(raw) {
  const sym = String(raw || '').trim().toUpperCase();
  return SYMBOL_REGEX.test(sym) ? sym : null;
}

export function registerMarketSocketHandlers(socket) {
  socket.on('market:subscribe', (payload) => {
    const channel = sanitizeChannel(payload?.symbol || payload?.channel);
    if (!channel) return;
    socket.join(`market:${channel}`);
  });

  socket.on('market:unsubscribe', (payload) => {
    const channel = sanitizeChannel(payload?.symbol || payload?.channel);
    if (!channel) return;
    socket.leave(`market:${channel}`);
  });

  socket.on('options:subscribe', (payload) => {
    const underlying = sanitizeChannel(payload?.underlying || 'NIFTY50');
    if (!underlying) return;
    socket.join(`options:${underlying}`);
  });

  socket.on('options:unsubscribe', (payload) => {
    const underlying = sanitizeChannel(payload?.underlying || 'NIFTY50');
    if (!underlying) return;
    socket.leave(`options:${underlying}`);
  });

  socket.on('rolling:subscribe', () => {
    socket.join('rolling:FEED');
  });

  socket.on('rolling:unsubscribe', () => {
    socket.leave('rolling:FEED');
  });

  const handleReplaySocketControl = (action) => async (payload) => {
    if (!socket.userId || !payload?.sessionId) return;
    try {
      const updated = await updateReplayPlayback(socket.userId, payload.sessionId, action);
      emitReplayStatus(socket.userId, updated.session);
      if (action === 'RESTART') {
        emitReplayTick(socket.userId, updated);
      }
    } catch {
      // Ignore unauthorized or invalid replay control payload safely
    }
  };

  socket.on('replay:start', handleReplaySocketControl('PLAY'));
  socket.on('replay:pause', handleReplaySocketControl('PAUSE'));
  socket.on('replay:resume', handleReplaySocketControl('RESUME'));
  socket.on('replay:restart', handleReplaySocketControl('RESTART'));
}

export function emitMarketPriceUpdate(payload) {
  const io = getIO();
  if (!io || !payload?.symbol) return;
  const symbol = sanitizeChannel(payload.symbol);
  if (!symbol) return;

  io.to(`market:${symbol}`).to('market:ALL').emit('market:price_update', payload);
  io.to(`market:${symbol}`).to('market:ALL').emit('market:quote', payload);
}

export function emitMarketCandleUpdate(payload) {
  const io = getIO();
  if (!io || !payload?.symbol) return;
  const symbol = sanitizeChannel(payload.symbol);
  if (!symbol) return;
  io.to(`market:${symbol}`).to('market:ALL').emit('market:candle', payload);
}

export function emitMarketIndexUpdate(payload) {
  const io = getIO();
  if (!io) return;

  const rooms = ['market:INDICES', 'market:ALL'];
  const idChannel = sanitizeChannel(payload?.id);
  if (idChannel) rooms.push(`market:${idChannel}`);

  let emitter = io;
  for (const room of rooms) {
    emitter = emitter.to(room);
  }
  emitter.emit('market:index_update', payload);
  emitter.emit('market:index-update', payload);
}

export function emitMarketStatus(clockState) {
  const io = getIO();
  if (!io || !clockState) return;
  io.to('market:ALL').to('market:INDICES').emit('market:status', clockState);
}

export function emitRollingUpdate(rollingStepResult) {
  const io = getIO();
  if (!io || !rollingStepResult) return;
  io.to('rolling:FEED').emit('rolling:status', rollingStepResult.status);
  if (!rollingStepResult.skipped) {
    io.to('rolling:FEED').emit('rolling:tick', rollingStepResult);
  }
}

export function emitReplayTick(userId, payload) {
  const io = getIO();
  if (!io || !userId) return;
  io.to(`user:${userId}`).emit('replay:tick', payload);
}

export function emitReplayStatus(userId, sessionSummary) {
  const io = getIO();
  if (!io || !userId || !sessionSummary) return;
  io.to(`user:${userId}`).emit('replay:status', sessionSummary);
}

export function emitOptionsChainUpdate(underlying, payload) {
  const io = getIO();
  if (!io || !underlying) return;
  const channel = sanitizeChannel(underlying);
  if (!channel) return;
  io.to(`options:${channel}`).emit('options:update', payload);
}

export function emitPrivateOrderUpdate(userId, payload) {
  const io = getIO();
  if (!io || !userId) return;
  io.to(`user:${userId}`).emit('order:updated', payload);
}

export function emitPrivateOptionsOrderUpdate(userId, payload) {
  const io = getIO();
  if (!io || !userId) return;
  io.to(`user:${userId}`).emit('options:order_updated', payload);
  io.to(`user:${userId}`).emit('order:updated', { optionOrder: payload.order });
}

export function emitPrivateOptionsPositionUpdate(userId, payload) {
  const io = getIO();
  if (!io || !userId) return;
  io.to(`user:${userId}`).emit('options:position_updated', payload);
}

export function emitPrivatePortfolioUpdate(userId, payload) {
  const io = getIO();
  if (!io || !userId) return;
  io.to(`user:${userId}`).emit('portfolio:updated', payload);
}
