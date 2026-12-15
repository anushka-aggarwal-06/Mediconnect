const { AppError, NotFoundError } = require('../utils/errors');

exports.notFound = (req, res, next) => next(new NotFoundError(`Route not found: ${req.method} ${req.originalUrl}`));

// CENTRALIZED ERROR HANDLER (4 arguments). Mongoose, JWT, Multer, JSON parse sab ke errors ek format me.
const logger = require('../config/logger');
exports.errorHandler = (err, req, res, next) => { // eslint-disable-line no-unused-vars
  let status = err.statusCode || 500;
  let message = err.message;
  let details = err.details;

  if (err.name === 'ValidationError' && err.errors) {            // Mongoose schema validation
    status = 400; message = 'Validation failed';
    details = Object.values(err.errors).map((e) => e.message);
  } else if (err.name === 'CastError') {                         // galat ObjectId etc.
    status = 400; message = `Invalid ${err.path}: ${err.value}`;
  } else if (err.code === 11000) {                               // duplicate key (unique index)
    status = 409; message = `Duplicate value for ${Object.keys(err.keyPattern || {}).join(', ') || 'a unique field'}`;
  } else if (err.type === 'entity.parse.failed') {
    status = 400; message = 'Invalid JSON body';
  } else if (err.name === 'MulterError') {
    status = 400; message = err.code === 'LIMIT_FILE_SIZE' ? 'File is too large' : err.message;
  } else if (!(err instanceof AppError) && status === 500) {
    logger.error('unhandled_error', { requestId: req.id, method: req.method, url: req.originalUrl, message: err.message, stack: err.stack });
    message = 'Something went wrong on the server';
    details = undefined;
  }
  res.status(status).json({ success: false, message, errors: details });
};
