const { BadRequestError } = require('../utils/errors');
// validate(checkFn): checkFn(req.body) errors ki list de to 400 bhejta hai
module.exports = (checkFn) => (req, res, next) => {
  const errors = checkFn(req.body || {});
  if (errors.length) return next(new BadRequestError('Validation failed', errors));
  next();
};
