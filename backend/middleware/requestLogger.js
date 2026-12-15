// CUSTOM MIDDLEWARE (request id) + MORGAN (HTTP access log) piped into WINSTON (structured JSON logs).
// Every request gets an id (x-request-id). It is returned in the response header, so a user report can be found in the logs.
const crypto = require('crypto');
const morgan = require('morgan');
const logger = require('../config/logger');
const env = require('../config/env');

const requestId = (req, res, next) => {
  req.id = req.headers['x-request-id'] || crypto.randomUUID();
  res.setHeader('x-request-id', req.id);
  next();
};

morgan.token('id', (req) => req.id);
morgan.token('uid', (req) => (req.user ? req.user.id : '-'));

// morgan builds one JSON string per request; the stream parses it and hands the object to winston.
const access = morgan((tokens, req, res) => JSON.stringify({
  requestId: tokens.id(req, res), method: tokens.method(req, res), url: tokens.url(req, res), status: Number(tokens.status(req, res)),
  ms: Number(tokens['response-time'](req, res)), bytes: tokens.res(req, res, 'content-length') || 0, userId: tokens.uid(req, res), ip: req.ip,
}), {
  skip: (req) => req.originalUrl.startsWith('/api/health'),
  stream: { write: (line) => { try { const o = JSON.parse(line); logger.log(o.status >= 500 ? 'error' : o.status >= 400 ? 'warn' : 'http', 'http_request', o); } catch { logger.http(line.trim()); } } },
});

module.exports = env.NODE_ENV === 'test' ? [requestId] : [requestId, access];
