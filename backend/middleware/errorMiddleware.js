function notFound(req, res) {
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}` });
}

function errorHandler(error, _req, res, _next) {
  const isMulterError = error.name === 'MulterError';
  const status = isMulterError
    ? (error.code === 'LIMIT_FILE_SIZE' ? 413 : 400)
    : (error.statusCode || 500);
  if (status === 500) {
    console.error(error);
  }
  res.status(status).json({
    success: false,
    message: isMulterError && error.code === 'LIMIT_FILE_SIZE'
      ? 'Image must be 5 MB or smaller.'
      : status === 500
        ? 'An unexpected server error occurred.'
        : error.message
  });
}

module.exports = { notFound, errorHandler };
