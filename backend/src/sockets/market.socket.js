import { getIO } from './socket.js';

const SYMBOL_REGEX = /^[A-Z0-9._-]{1,20}$/;

function sanitizeChannel(raw) {
  const sym = String(raw || '').trim().toUpperCase();
  return SYMBOL_REGEX.test(sym) ? sym : null;
}

export function registerMarketSocketHandlers(socket) {
  socket.on('market:subscribe', (payload) => {
    const channel = sanitizeChannel(payload?.symbol);
    if (!channel) return;
    socket.join(`market:${channel}`);
  });

  socket.on('market:unsubscribe', (payload) => {
    const channel = sanitizeChannel(payload?.symbol);
    if (!channel) return;
    socket.leave(`market:${channel}`);
  });
}

export function emitMarketPriceUpdate(payload) {
  const io = getIO();
  if (!io || !payload?.symbol) return;
  const symbol = sanitizeChannel(payload.symbol);
  if (!symbol) return;

  io.to(`market:${symbol}`).to('market:ALL').emit('market:price_update', payload);
}

export function emitMarketIndexUpdate(payload) {
  const io = getIO();
  if (!io) return;

  const targetRooms = io.to('market:INDICES').to('market:ALL');
  const idChannel = sanitizeChannel(payload?.id);
  if (idChannel) {
    targetRooms.to(`market:${idChannel}`);
  }
  targetRooms.emit('market:index_update', payload);
}

export function emitPrivateOrderUpdate(userId, payload) {
  const io = getIO();
  if (!io || !userId) return;
  io.to(`user:${userId}`).emit('order:updated', payload);
}

export function emitPrivatePortfolioUpdate(userId, payload) {
  const io = getIO();
  if (!io || !userId) return;
  io.to(`user:${userId}`).emit('portfolio:updated', payload);
}
