import { ApiError } from '../utils/ApiError.js';

function hasUnsafeMongoOperator(value) {
  if (!value || typeof value !== 'object') return false;
  if (Array.isArray(value)) {
    return value.some(hasUnsafeMongoOperator);
  }
  for (const [k, v] of Object.entries(value)) {
    if (k.startsWith('$') || k.includes('.')) {
      return true;
    }
    if (hasUnsafeMongoOperator(v)) {
      return true;
    }
  }
  return false;
}

export function sanitizeNoSql(req, _res, next) {
  if (
    hasUnsafeMongoOperator(req.body) ||
    hasUnsafeMongoOperator(req.query) ||
    hasUnsafeMongoOperator(req.params)
  ) {
    return next(
      new ApiError(400, 'Potentially unsafe query operators are not allowed.', 'VALIDATION_ERROR')
    );
  }
  return next();
}

export function validate({ body, query, params }) {
  return (req, _res, next) => {
    try {
      if (body) {
        const parsed = body.safeParse(req.body);
        if (!parsed.success) {
          const msg = parsed.error.issues.map((i) => i.message).join('; ');
          return next(new ApiError(400, msg, 'VALIDATION_ERROR'));
        }
        req.body = parsed.data;
      }

      if (query) {
        const parsed = query.safeParse(req.query);
        if (!parsed.success) {
          const msg = parsed.error.issues.map((i) => i.message).join('; ');
          return next(new ApiError(400, msg, 'VALIDATION_ERROR'));
        }
        req.query = parsed.data;
      }

      if (params) {
        const parsed = params.safeParse(req.params);
        if (!parsed.success) {
          const msg = parsed.error.issues.map((i) => i.message).join('; ');
          return next(new ApiError(400, msg, 'VALIDATION_ERROR'));
        }
        req.params = parsed.data;
      }

      return next();
    } catch (err) {
      return next(err);
    }
  };
}
