// ============================================================
// Global Error Handler
// Catches any error passed via next(err) in route handlers.
// Returns a consistent JSON error response.
// ============================================================
// Photo-upload limits (multer). These errors are thrown by the upload
// middleware BEFORE the route runs, so a route's own try/catch never sees
// them; map them here so every upload route answers 400, not 500.
const MULTER_MESSAGES = {
  LIMIT_FILE_SIZE:       'File too large. Maximum size is 5MB per photo.',
  LIMIT_FILE_COUNT:      'Too many files. Maximum 5 photos per upload.',
  LIMIT_UNEXPECTED_FILE: 'Too many files. Maximum 5 photos per upload.',
};

function errorHandler(err, req, res, next) {
  if (err.name === 'MulterError') {
    err.statusCode = 400;
    err.message = MULTER_MESSAGES[err.code] || 'Photo upload could not be read. Please try again.';
  }

  console.error(`[ERROR] ${req.method} ${req.path}:`, err.message);

  const statusCode = err.statusCode || err.status || 500;

  res.status(statusCode).json({
    error: err.message || 'An unexpected server error occurred.',
    // stack only in dev for 5xx — never for 4xx (which may be user-visible)
    ...(process.env.NODE_ENV === 'development' && statusCode >= 500 && { stack: err.stack }),
  });
}

// Helper — create an error with a specific HTTP status code
function createError(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

module.exports = { errorHandler, createError };
