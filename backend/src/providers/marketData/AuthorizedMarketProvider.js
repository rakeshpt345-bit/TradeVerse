import { ApiError } from '../../utils/ApiError.js';
import { MarketDataProvider } from './MarketDataProvider.js';

/**
 * Adapter skeleton for a future licensed/authorized market data provider.
 * Intentionally refuses to fabricate live quotes without valid credentials and integration.
 */
export class AuthorizedMarketProvider extends MarketDataProvider {
  constructor(apiKey) {
    super();
    this.apiKey = apiKey;
  }

  assertConfigured() {
    if (!this.apiKey) {
      throw new ApiError(
        501,
        'Authorized market data provider is not configured. Set MARKET_DATA_PROVIDER=simulated or configure valid credentials.',
        'PROVIDER_NOT_CONFIGURED'
      );
    }
    throw new ApiError(
      501,
      'Authorized external market feed adapter has not been connected yet.',
      'PROVIDER_NOT_IMPLEMENTED'
    );
  }

  async getStocks() {
    this.assertConfigured();
  }

  async getStock() {
    this.assertConfigured();
  }

  async getIndices() {
    this.assertConfigured();
  }

  async getIndex() {
    this.assertConfigured();
  }

  async getCandles() {
    this.assertConfigured();
  }

  async getIndexCandles() {
    this.assertConfigured();
  }
}
