// CUSTOM ERROR CLASSES: har class ka apna HTTP status code hai. Controller me `throw new NotFoundError(...)` likhte hain.
class AppError extends Error {
  constructor(message, statusCode = 500, details) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.details = details;
  }
}
class BadRequestError extends AppError { constructor(m = 'Bad request', d) { super(m, 400, d); } }
class UnauthorizedError extends AppError { constructor(m = 'Please login first') { super(m, 401); } }
class ForbiddenError extends AppError { constructor(m = 'You are not allowed to do this') { super(m, 403); } }
class NotFoundError extends AppError { constructor(m = 'Not found') { super(m, 404); } }
class ConflictError extends AppError { constructor(m = 'Conflict') { super(m, 409); } }
module.exports = { AppError, BadRequestError, UnauthorizedError, ForbiddenError, NotFoundError, ConflictError };
