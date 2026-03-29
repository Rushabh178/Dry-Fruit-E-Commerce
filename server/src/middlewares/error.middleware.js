import { createApiError } from '../utils/apiResponse.js';

export function notFoundHandler(req, res) {
  return res.status(404).json(
    createApiError({
      message: `Route not found: ${req.originalUrl}`
    })
  );
}

export function globalErrorHandler(error, _req, res, _next) {
  const statusCode = error.statusCode || 500;
  const message = statusCode === 500 ? 'Internal server error.' : error.message;

  if (statusCode >= 500) {
    // eslint-disable-next-line no-console
    console.error(error);
  }

  return res.status(statusCode).json(
    createApiError({
      message,
      details: error.details || null
    })
  );
}
