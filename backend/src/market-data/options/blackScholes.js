/**
 * Black-Scholes European Option Pricing & Implied Volatility Engine.
 * All option prices generated here are synthetic educational model outputs.
 * Units:
 * - spotPrice (S): rupees (> 0)
 * - strikePrice (K): rupees (> 0)
 * - timeToExpiryYears (T): calendar years (>= 0), e.g. daysToExpiry / 365
 * - riskFreeRate (r): annualized decimal (>= 0), e.g. 0.065 for 6.5% p.a.
 * - volatility (sigma): annualized decimal (>= 0), e.g. 0.16 for 16% p.a.
 */

const SQRT_2PI = Math.sqrt(2 * Math.PI);

export function normalPdf(x) {
  if (!Number.isFinite(x)) return 0;
  return Math.exp(-0.5 * x * x) / SQRT_2PI;
}

/**
 * Abramowitz & Stegun (26.2.17) rational approximation for Standard Normal CDF N(x).
 * Maximum absolute error < 7.5e-8.
 */
export function normalCdf(x) {
  if (!Number.isFinite(x)) {
    return x > 0 ? 1 : 0;
  }
  if (x < -10) return 0;
  if (x > 10) return 1;

  const sign = x < 0 ? -1 : 1;
  const z = Math.abs(x);
  const t = 1 / (1 + 0.2316419 * z);
  const poly =
    t *
    (0.31938153 +
      t *
        (-0.356563782 +
          t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  const prob = 1 - normalPdf(z) * poly;
  return sign === 1 ? prob : 1 - prob;
}

export function normalizeOptionType(optionType) {
  const upper = String(optionType || '').trim().toUpperCase();
  if (upper === 'CE' || upper === 'CALL') return 'CE';
  if (upper === 'PE' || upper === 'PUT') return 'PE';
  throw new Error(`Invalid optionType "${optionType}". Expected CE or PE.`);
}

export function validateBlackScholesInputs({
  spotPrice,
  strikePrice,
  timeToExpiryYears,
  riskFreeRate = 0.065,
  volatility = 0.16,
  optionType = 'CE',
}) {
  const S = Number(spotPrice);
  const K = Number(strikePrice);
  const T = Number(timeToExpiryYears);
  const r = Number(riskFreeRate);
  const sigma = Number(volatility);

  if (!Number.isFinite(S) || S <= 0) {
    throw new Error('Underlying spotPrice must be a finite positive number.');
  }
  if (!Number.isFinite(K) || K <= 0) {
    throw new Error('Option strikePrice must be a finite positive number.');
  }
  if (!Number.isFinite(T) || T < 0) {
    throw new Error('timeToExpiryYears cannot be negative or non-finite.');
  }
  if (!Number.isFinite(r) || r < -0.5 || r > 1) {
    throw new Error('riskFreeRate must be finite within [-0.5, 1].');
  }
  if (!Number.isFinite(sigma) || sigma < 0 || sigma > 5) {
    throw new Error('volatility must be a finite number within [0, 5].');
  }

  return {
    S,
    K,
    T,
    r,
    sigma,
    type: normalizeOptionType(optionType),
  };
}

export function calculateBlackScholesPrice(params) {
  const { S, K, T, r, sigma, type } = validateBlackScholesInputs(params);

  const intrinsic = type === 'CE' ? Math.max(0, S - K) : Math.max(0, K - S);

  if (T === 0 || sigma === 0) {
    const pvK = T === 0 ? K : K * Math.exp(-r * T);
    const detVal = type === 'CE' ? Math.max(0, S - pvK) : Math.max(0, pvK - S);
    const clamped = Math.max(intrinsic * (T === 0 ? 1 : 0), detVal);
    return {
      price: Number(clamped.toFixed(4)),
      intrinsicValue: Number(intrinsic.toFixed(4)),
      timeValue: Number(Math.max(0, clamped - intrinsic).toFixed(4)),
      d1: null,
      d2: null,
    };
  }

  const sqrtT = Math.sqrt(T);
  const d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * sqrtT);
  const d2 = d1 - sigma * sqrtT;
  const discount = Math.exp(-r * T);

  const rawPrice =
    type === 'CE'
      ? S * normalCdf(d1) - K * discount * normalCdf(d2)
      : K * discount * normalCdf(-d2) - S * normalCdf(-d1);

  const lowerBound =
    type === 'CE' ? Math.max(0, S - K * discount) : Math.max(0, K * discount - S);
  const safePrice = Number.isFinite(rawPrice) ? Math.max(lowerBound, rawPrice) : lowerBound;

  return {
    price: Number(safePrice.toFixed(4)),
    intrinsicValue: Number(intrinsic.toFixed(4)),
    timeValue: Number(Math.max(0, safePrice - intrinsic).toFixed(4)),
    d1,
    d2,
  };
}

/**
 * Estimates annualized Implied Volatility from option market price using safeguarded
 * hybrid Newton-Raphson + bisection solver so convergence is guaranteed without NaN/Infinity.
 */
export function estimateImpliedVolatility({
  optionPrice,
  spotPrice,
  strikePrice,
  timeToExpiryYears,
  riskFreeRate = 0.065,
  optionType = 'CE',
  maxIterations = 60,
  tolerance = 1e-6,
}) {
  const { S, K, T, r, type } = validateBlackScholesInputs({
    spotPrice,
    strikePrice,
    timeToExpiryYears,
    riskFreeRate,
    volatility: 0.2,
    optionType,
  });

  const targetPrice = Number(optionPrice);
  if (!Number.isFinite(targetPrice) || targetPrice <= 0) {
    throw new Error('Option price must be positive to estimate implied volatility.');
  }
  if (T <= 0) {
    return 0;
  }

  const discount = Math.exp(-r * T);
  const lowerIntrinsic =
    type === 'CE' ? Math.max(0, S - K * discount) : Math.max(0, K * discount - S);
  if (targetPrice <= lowerIntrinsic + 1e-8) {
    return 0.001;
  }

  let low = 0.001;
  let high = 5.0;
  let sigma = Math.min(high, Math.max(low, 0.2));
  const sqrtT = Math.sqrt(T);

  for (let i = 0; i < maxIterations; i += 1) {
    const { price, d1 } = calculateBlackScholesPrice({
      spotPrice: S,
      strikePrice: K,
      timeToExpiryYears: T,
      riskFreeRate: r,
      volatility: sigma,
      optionType: type,
    });
    const diff = price - targetPrice;
    if (Math.abs(diff) < tolerance) {
      return Number(sigma.toFixed(6));
    }

    if (diff < 0) {
      low = sigma;
    } else {
      high = sigma;
    }

    const vega = d1 !== null ? S * normalPdf(d1) * sqrtT : 0;
    const nextNewton = vega > 1e-8 ? sigma - diff / vega : (low + high) / 2;

    if (nextNewton > low && nextNewton < high && Number.isFinite(nextNewton)) {
      sigma = nextNewton;
    } else {
      sigma = (low + high) / 2;
    }
  }

  return Number(((low + high) / 2).toFixed(6));
}
