import {
  calculateBlackScholesPrice,
  normalCdf,
  normalPdf,
  validateBlackScholesInputs,
} from './blackScholes.js';

/**
 * European Option Greeks Module (Educational Black-Scholes Conventions):
 * - Delta: dV/dS (CE in [0, 1], PE in [-1, 0])
 * - Gamma: d2V/dS2 (per 1-rupee underlying change, >= 0)
 * - Theta: Daily calendar decay (Annual Theta / 365)
 * - Vega: Sensitivity per 1% (0.01) change in implied volatility (Raw Vega / 100)
 */

export function calculateOptionPriceAndGreeks(params) {
  const { S, K, T, r, sigma, type } = validateBlackScholesInputs(params);
  const pricing = calculateBlackScholesPrice({
    spotPrice: S,
    strikePrice: K,
    timeToExpiryYears: T,
    riskFreeRate: r,
    volatility: sigma,
    optionType: type,
  });

  if (T === 0 || sigma === 0) {
    let delta = 0;
    if (type === 'CE') {
      delta = S > K ? 1 : S < K ? 0 : 0.5;
    } else {
      delta = S < K ? -1 : S > K ? 0 : -0.5;
    }
    return {
      price: pricing.price,
      intrinsicValue: pricing.intrinsicValue,
      timeValue: pricing.timeValue,
      greeks: {
        delta: Number(delta.toFixed(4)),
        gamma: 0,
        theta: 0,
        thetaAnnual: 0,
        vega: 0,
        vegaRaw: 0,
      },
    };
  }

  const sqrtT = Math.sqrt(T);
  const d1 = pricing.d1;
  const d2 = pricing.d2;
  const pdfD1 = normalPdf(d1);
  const discount = Math.exp(-r * T);

  const delta = type === 'CE' ? normalCdf(d1) : normalCdf(d1) - 1;
  const gamma = pdfD1 / (S * sigma * sqrtT);

  const commonThetaTerm = -(S * pdfD1 * sigma) / (2 * sqrtT);
  const thetaAnnual =
    type === 'CE'
      ? commonThetaTerm - r * K * discount * normalCdf(d2)
      : commonThetaTerm + r * K * discount * normalCdf(-d2);
  const thetaPerDay = thetaAnnual / 365;

  const vegaRaw = S * pdfD1 * sqrtT;
  const vegaPerOnePercent = vegaRaw / 100;

  return {
    price: pricing.price,
    intrinsicValue: pricing.intrinsicValue,
    timeValue: pricing.timeValue,
    greeks: {
      delta: Number(delta.toFixed(4)),
      gamma: Number(gamma.toFixed(6)),
      theta: Number(thetaPerDay.toFixed(4)),
      thetaAnnual: Number(thetaAnnual.toFixed(4)),
      vega: Number(vegaPerOnePercent.toFixed(4)),
      vegaRaw: Number(vegaRaw.toFixed(4)),
    },
  };
}
