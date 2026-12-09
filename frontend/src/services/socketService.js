import { io } from 'socket.io-client';
import { isMockMode } from './apiClient.js';

const SOCKET_URL = import.meta.env?.VITE_SOCKET_URL || 'http://localhost:5000';

class MarketSocketService {
  constructor() {
    this.socket = null;
    this.mockInterval = null;
  }

  connect(onPriceTick, onIndexTick) {
    if (!isMockMode()) {
      if (this.socket?.connected) return;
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
        this.socket.emit('market:subscribe', { symbol: 'ALL' });
        this.socket.emit('market:subscribe', { symbol: 'INDICES' });
      });

      this.socket.on('market:price_update', (payload) => {
        if (onPriceTick) onPriceTick(payload);
      });

      this.socket.on('market:index_update', (payload) => {
        if (onIndexTick) onIndexTick(payload);
      });
      return;
    }

    // Simulated periodic price updates for educational paper trading preview
    if (this.mockInterval) clearInterval(this.mockInterval);
    this.mockInterval = setInterval(() => {
      if (onPriceTick) {
        onPriceTick({ simulated: true, timestamp: new Date().toISOString() });
      }
      if (onIndexTick) {
        onIndexTick({ simulated: true, timestamp: new Date().toISOString() });
      }
    }, 4500);
  }

  subscribeSymbol(symbol) {
    if (this.socket?.connected && symbol) {
      this.socket.emit('market:subscribe', { symbol });
    }
  }

  unsubscribeSymbol(symbol) {
    if (this.socket?.connected && symbol) {
      this.socket.emit('market:unsubscribe', { symbol });
    }
  }

  disconnect() {
    if (this.socket) {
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
