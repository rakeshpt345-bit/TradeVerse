import { getEnv } from '../../config/environment.js';
import { ApiError } from '../../utils/ApiError.js';

export const SEBI_REFERENCE_NOTICE =
  'SEBI circular HO/47/17/12(11)2025-MRD-POD3/I/11107/2026 (8 May 2026) — External exchange market data requires formal authorization and cannot be activated solely via environment flags.';

/**
 * Evaluates whether licensed/external exchange market data is legally and technically eligible.
 * By default, TradeVerse remains strictly in synthetic/simulated educational mode.
 */
export function evaluateDataEligibility(overrides = {}) {
  const env = { ...getEnv(), ...overrides };
  const exchangeDataEnabled = Boolean(env.EXCHANGE_DATA_ENABLED);
  const licenseStatus = String(env.EXCHANGE_DATA_LICENSE_STATUS || 'not_approved').toLowerCase();
  const hasVendorAgreement = Boolean(String(overrides.vendorAgreementId || '').trim());
  const hasExchangeApproval = Boolean(String(overrides.exchangeApprovalRef || '').trim());
  const hasApiKey = Boolean(String(env.MARKET_DATA_API_KEY || '').trim());

  const reasons = [];
  if (!exchangeDataEnabled) {
    reasons.push('EXCHANGE_DATA_ENABLED is false.');
  }
  if (licenseStatus !== 'approved') {
    reasons.push(`EXCHANGE_DATA_LICENSE_STATUS is "${licenseStatus}" (requires "approved").`);
  }
  if (!hasApiKey) {
    reasons.push('Licensed vendor MARKET_DATA_API_KEY is missing.');
  }
  if (!hasVendorAgreement || !hasExchangeApproval) {
    reasons.push('Verified exchange approval and licensed data-vendor agreement metadata are absent.');
  }

  return {
    allowed: reasons.length === 0,
    activeMode: 'SIMULATED',
    sourceType: 'SYNTHETIC_SAMPLE',
    optionsDataMode: env.OPTIONS_DATA_MODE || 'synthetic',
    exchangeDataEnabled,
    licenseStatus,
    simulationOffsetDays: env.SIMULATION_OFFSET_DAYS || 30,
    notice: SEBI_REFERENCE_NOTICE,
    reasons,
  };
}

/**
 * Rejects any attempt to activate external exchange feeds unless full documented
 * approval metadata, license status, and vendor credentials are present.
 */
export function assertExchangeDataActivationAllowed(overrides = {}) {
  const report = evaluateDataEligibility(overrides);
  if (!report.allowed) {
    throw new ApiError(
      501,
      `External exchange data feed cannot be activated: ${report.reasons.join(' ')} ${SEBI_REFERENCE_NOTICE}`,
      'EXCHANGE_DATA_DISABLED',
      report
    );
  }
  return report;
}
