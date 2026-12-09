import { ApiError } from '../utils/ApiError.js';
import { logger } from '../utils/logger.js';

export function notFoundHandler(req, _res, next) {
  next(new ApiError(404, `Route ${req.method} ${req.originalUrl} not found`, 'NOT_FOUND'));
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      code: err.code,
      ...err.extra,
    });
  }

  // Mongoose duplicate key
  if (err?.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || 'resource';
    return res.status(409).json({
      success: false,
      message: `Duplicate ${field} already exists.`,
      code: 'CONFLICT',
    });
  }

  // Mongoose CastError (invalid ObjectId)
  if (err?.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: 'Invalid identifier format.',
      code: 'INVALID_ID',
    });
  }

  // CORS origin rejection
  if (err?.message?.includes('CORS policy')) {
    return res.status(403).json({
      success: false,
      message: err.message,
      code: 'CORS_FORBIDDEN',
    });
  }

  logger.error('Unhandled backend error', { message: err?.message });

  const isProd = process.env.NODE_ENV === 'production';
  return res.status(500).json({
    success: false,
    message: isProd ? 'An unexpected server error occurred.' : err?.message || 'Internal error',
    code: 'INTERNAL_ERROR',
  });
}
