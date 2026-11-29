'use strict';

function notFoundHandler(req, res) {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({
      ok: false,
      message: 'API endpoint not found.',
    });
  }
  return res.status(404).send('Not Found');
}

function errorHandler(err, req, res, _next) {
  // Handle malformed JSON bodies safely
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({
      ok: false,
      message: 'Invalid JSON request body.',
    });
  }

  // Handle CORS rejection
  if (err && err.message === 'CORS_ORIGIN_DENIED') {
    return res.status(403).json({
      ok: false,
      message: 'Origin not allowed by CORS policy.',
    });
  }

  const statusCode = err && Number.isInteger(err.statusCode) ? err.statusCode : 500;
  const isOperational = Boolean(err && err.isOperational);

  if (statusCode >= 500 && !isOperational) {
    console.error('[ServerError]', err?.message || 'Unexpected error');
  }

  const payload = {
    ok: false,
    message: isOperational
      ? err.message
      : 'An internal server error occurred. Please try again later.',
  };

  if (err && err.errors) {
    payload.errors = err.errors;
  }

  return res.status(statusCode).json(payload);
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
