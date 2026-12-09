export class ApiError extends Error {
  constructor(statusCode, message, code = 'INTERNAL_ERROR', extra = {}) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
    this.extra = extra;
  }
}
