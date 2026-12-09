import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import { createCorsOptions } from '../config/cors.js';
import { getEnv } from '../config/environment.js';
import User from '../models/User.js';
import { logger } from '../utils/logger.js';
import { registerMarketSocketHandlers } from './market.socket.js';

let ioInstance = null;

export function getIO() {
  return ioInstance;
}

export function initSocketServer(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: createCorsOptions(),
  });

  // Optional authentication for private user rooms; public market data remains accessible
  ioInstance.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization?.startsWith('Bearer ')
          ? socket.handshake.headers.authorization.slice(7).trim()
          : null);

      if (!token) {
        return next();
      }

      const decoded = jwt.verify(token, getEnv().JWT_SECRET);
      if (decoded?.sub) {
        const user = await User.findById(decoded.sub);
        if (user && user.tokenVersion === decoded.tokenVersion) {
          socket.userId = user._id.toString();
        }
      }
      return next();
    } catch {
      // Do not block public market feed when an invalid/stale socket token is absent or ignored
      return next();
    }
  });

  ioInstance.on('connection', (socket) => {
    if (socket.userId) {
      socket.join(`user:${socket.userId}`);
    }

    registerMarketSocketHandlers(socket);

    socket.on('disconnect', () => {
      logger.info('Socket disconnected', { socketId: socket.id });
    });
  });

  return ioInstance;
}
