/**
 * Provider-independent market data interface.
 * Concrete providers (SimulatedMarketProvider, AuthorizedMarketProvider) implement these methods.
 */
export class MarketDataProvider {
  async getStocks(_filters) {
    throw new Error('MarketDataProvider.getStocks() must be implemented');
  }

  async getStock(_symbol, _exchange) {
    throw new Error('MarketDataProvider.getStock() must be implemented');
  }

  async getIndices() {
    throw new Error('MarketDataProvider.getIndices() must be implemented');
  }

  async getIndex(_indexId) {
    throw new Error('MarketDataProvider.getIndex() must be implemented');
  }

  async getCandles(_symbol, _timeframe, _exchange) {
    throw new Error('MarketDataProvider.getCandles() must be implemented');
  }

  async getIndexCandles(_indexId, _timeframe) {
    throw new Error('MarketDataProvider.getIndexCandles() must be implemented');
  }

  subscribe(_symbol, _listener) {
    throw new Error('MarketDataProvider.subscribe() must be implemented');
  }

  unsubscribe(_symbol, _listener) {
    throw new Error('MarketDataProvider.unsubscribe() must be implemented');
  }
}
