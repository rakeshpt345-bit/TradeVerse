import rateLimit from 'express-rate-limit';

function buildRateLimitResponse(_req, res) {
  return res.status(429).json({
    success: false,
    message: 'Too many requests. Please slow down and try again shortly.',
    code: 'RATE_LIMITED',
  });
}

export function createAuthRateLimiter(maxRequests = 25) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    handler: buildRateLimitResponse,
  });
}

export function createApiRateLimiter(maxRequests = 300) {
  return rateLimit({
    windowMs: 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    handler: buildRateLimitResponse,
  });
}
