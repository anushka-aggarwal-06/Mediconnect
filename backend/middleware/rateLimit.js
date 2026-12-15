// RATE LIMITING (custom middleware on top of the cache layer, so it works across many server instances when Redis is used).
// Fixed window counter: first request starts the window, each request increments, > max => 429 Too Many Requests.
const env = require('../config/env');
const cache = require('../config/cache');
const { AppError } = require('../utils/errors');

module.exports = ({ name = 'api', max = env.RATE_LIMIT_MAX, windowSeconds = env.RATE_LIMIT_WINDOW_SECONDS, keyFn } = {}) => async (req, res, next) => {
  if (env.NODE_ENV === 'test' && !process.env.RATE_LIMIT_IN_TEST) return next();
  const who = keyFn ? keyFn(req) : req.ip;
  const { count, ttl } = await cache.incr(`rl:${name}:${who}`, windowSeconds);
  res.setHeader('X-RateLimit-Limit', max);
  res.setHeader('X-RateLimit-Remaining', Math.max(max - count, 0));
  if (count > max) {
    res.setHeader('Retry-After', ttl);
    return next(new AppError(`Too many requests. Try again in ${ttl} seconds.`, 429));
  }
  next();
};
