import { MarketDataProvider } from '../../providers/marketData/MarketDataProvider.js';
import { ApiError } from '../../utils/ApiError.js';
import { assertExchangeDataActivationAllowed } from '../policy/dataEligibilityService.js';

/**
 * Placeholder interface for a future formally licensed market data vendor.
 * Enforces strict policy rejection whenever formal exchange approval metadata is missing.
 */
export class LicensedMarketDataProvider extends MarketDataProvider {
  constructor(options = {}) {
    super();
    this.options = options;
  }

  assertLicensedAccess() {
    assertExchangeDataActivationAllowed(this.options);
    throw new ApiError(
      501,
      'Licensed external market data connector is intentionally disabled in this educational build.',
      'LICENSED_PROVIDER_DISABLED'
    );
  }

  async getStocks() {
    this.assertLicensedAccess();
  }

  async getStock() {
    this.assertLicensedAccess();
  }

  async getIndices() {
    this.assertLicensedAccess();
  }

  async getIndex() {
    this.assertLicensedAccess();
  }

  async getCandles() {
    this.assertLicensedAccess();
  }

  async getIndexCandles() {
    this.assertLicensedAccess();
  }
}
