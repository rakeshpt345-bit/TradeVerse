import jwt from 'jsonwebtoken';
import { getEnv } from '../config/environment.js';
import User from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const requireAuth = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    throw new ApiError(401, 'Authentication token is required.', 'UNAUTHORIZED');
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new ApiError(401, 'Authentication token is missing.', 'UNAUTHORIZED');
  }

  let decoded;
  try {
    decoded = jwt.verify(token, getEnv().JWT_SECRET);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new ApiError(401, 'Session expired. Please sign in again.', 'TOKEN_EXPIRED');
    }
    throw new ApiError(401, 'Invalid authentication token.', 'INVALID_TOKEN');
  }

  if (!decoded?.sub) {
    throw new ApiError(401, 'Invalid token payload.', 'INVALID_TOKEN');
  }

  const user = await User.findById(decoded.sub);
  if (!user) {
    throw new ApiError(401, 'Authenticated user no longer exists.', 'UNAUTHORIZED');
  }

  if (decoded.tokenVersion !== user.tokenVersion) {
    throw new ApiError(
      401,
      'Session has been invalidated. Please sign in again.',
      'TOKEN_REVOKED'
    );
  }

  req.user = user;
  req.authTokenPayload = decoded;
  next();
});

export const optionalAuth = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return next();
  }
  const token = authHeader.slice(7).trim();
  if (!token) return next();

  try {
    const decoded = jwt.verify(token, getEnv().JWT_SECRET);
    if (decoded?.sub) {
      const user = await User.findById(decoded.sub);
      if (user && decoded.tokenVersion === user.tokenVersion) {
        req.user = user;
        req.authTokenPayload = decoded;
      }
    }
  } catch {
    // Public route fallback if token is absent/expired
  }
  return next();
});
