import logger from "../utils/logger.js";

export const errorHandler = (err, req, res, next) => {
  logger.error('Unhandled error', {
    message: err.message,
    stack: process.env.NODE_ENV === 'development' ? err.stack: undefined,
    url: req.originalUrl,
    method: req.method,
  });

  if (err.code === 'P2002') {
    return res.status(409).json({
      status: 'error',
      message: 'A record with this information already exists.' 
    });
  }
  if (err.code === 'P2025') {
    return res.status(404).json ({
      satus: 'error',
      message: 'Record not found.'
    });
  }

  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({ status: 'error', message: 'Invalid token.'});
  }
  if (err.name === 'TokenExpiredError') {
     return res.status(401).json({
      status: 'error', message: 'Token expired. Please log in again.'
     });
  }

  const statusCode = err.statusCode || 500;
  const message = process.env.NODE_ENV === 'production' && statusCode === 500 ? 'An internal server error occurred.': err.message || 'Something went wrong.';
  
  return res.status(statusCode).json({ status: 'error', message });
};

export const notFound = (req, res) => {
  res.status(404).json({
    status: 'error',
    message: `Route ${req.method} ${req.originalUrl} not found.`,
  });
}; 