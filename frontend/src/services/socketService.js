import { io } from 'socket.io-client';
import { isMockMode } from './apiClient.js';

const SOCKET_URL = import.meta.env?.VITE_SOCKET_URL || 'http://localhost:5000';

class MarketSocketService {
  constructor() {
    this.socket = null;
    this.mockInterval = null;
    this.customListeners = new Map();
    this.callbacks = {
      onPriceTick: null,
      onIndexTick: null,
      onStatusUpdate: null,
    };
    this.subscribedSymbols = new Set();
    this.subscribedOptions = null;
    this.rollingSubscribed = false;
  }

  connect(onPriceTick, onIndexTick, onStatusUpdate) {
    this.callbacks = { onPriceTick, onIndexTick, onStatusUpdate };

    if (!isMockMode()) {
      // Reuse existing connecting or connected socket cleanly to prevent duplicate listeners
      if (this.socket) {
        if (!this.socket.connected) {
          this.socket.connect();
        }
        return;
      }

      const token =
        typeof localStorage !== 'undefined'
          ? localStorage.getItem('tradeverse_token')
          : null;

      this.socket = io(SOCKET_URL, {
        transports: ['websocket'],
        autoConnect: true,
        reconnectionAttempts: 5,
        ...(token ? { auth: { token } } : {}),
      });

      this.socket.on('connect', () => {
        this.socket?.emit('market:subscribe', { symbol: 'ALL' });
        this.socket?.emit('market:subscribe', { symbol: 'INDICES' });
        for (const sym of this.subscribedSymbols) {
          this.socket?.emit('market:subscribe', { symbol: sym });
        }
        if (this.subscribedOptions) {
          this.socket?.emit('options:subscribe', { underlying: this.subscribedOptions });
        }
        if (this.rollingSubscribed) {
          this.socket?.emit('rolling:subscribe');
        }
      });

      this.socket.on('market:price_update', (payload) => {
        this.callbacks.onPriceTick?.(payload);
      });

      this.socket.on('market:index_update', (payload) => {
        this.callbacks.onIndexTick?.(payload);
      });

      this.socket.on('market:status', (payload) => {
        this.callbacks.onStatusUpdate?.(payload);
      });

      for (const [event, handlers] of this.customListeners.entries()) {
        for (const handler of handlers) {
          this.socket.on(event, handler);
        }
      }
      return;
    }

    // Simulated periodic price updates for standalone demo mode
    if (this.mockInterval) clearInterval(this.mockInterval);
    this.mockInterval = setInterval(() => {
      this.callbacks.onPriceTick?.({ simulated: true, timestamp: new Date().toISOString() });
      this.callbacks.onIndexTick?.({ simulated: true, timestamp: new Date().toISOString() });
    }, 4500);
  }

  onEvent(eventName, handler) {
    if (!eventName || typeof handler !== 'function') return;
    if (!this.customListeners.has(eventName)) {
      this.customListeners.set(eventName, new Set());
    }
    const handlers = this.customListeners.get(eventName);
    if (handlers.has(handler)) {
      return;
    }
    handlers.add(handler);
    if (this.socket) {
      this.socket.on(eventName, handler);
    }
  }

  offEvent(eventName, handler) {
    const handlers = this.customListeners.get(eventName);
    if (handlers) {
      handlers.delete(handler);
      if (handlers.size === 0) this.customListeners.delete(eventName);
    }
    if (this.socket && handler) {
      this.socket.off(eventName, handler);
    }
  }

  subscribeSymbol(symbol) {
    if (!symbol) return;
    const sym = String(symbol).trim().toUpperCase();
    this.subscribedSymbols.add(sym);
    if (this.socket?.connected) {
      this.socket.emit('market:subscribe', { symbol: sym });
    }
  }

  unsubscribeSymbol(symbol) {
    if (!symbol) return;
    const sym = String(symbol).trim().toUpperCase();
    this.subscribedSymbols.delete(sym);
    if (this.socket?.connected) {
      this.socket.emit('market:unsubscribe', { symbol: sym });
    }
  }

  subscribeOptions(underlying = 'NIFTY50') {
    if (!underlying) return;
    this.subscribedOptions = underlying;
    if (this.socket?.connected) {
      this.socket.emit('options:subscribe', { underlying });
    }
  }

  unsubscribeOptions(underlying = 'NIFTY50') {
    if (this.subscribedOptions === underlying) {
      this.subscribedOptions = null;
    }
    if (this.socket?.connected && underlying) {
      this.socket.emit('options:unsubscribe', { underlying });
    }
  }

  subscribeRolling() {
    this.rollingSubscribed = true;
    if (this.socket?.connected) {
      this.socket.emit('rolling:subscribe');
    }
  }

  unsubscribeRolling() {
    this.rollingSubscribed = false;
    if (this.socket?.connected) {
      this.socket.emit('rolling:unsubscribe');
    }
  }

  emitReplayControl(action, sessionId) {
    if (this.socket?.connected && sessionId) {
      this.socket.emit(`replay:${action}`, { sessionId });
    }
  }

  disconnect() {
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }
    if (this.mockInterval) {
      clearInterval(this.mockInterval);
      this.mockInterval = null;
    }
  }
}

export const marketSocketService = new MarketSocketService();
