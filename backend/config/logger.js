// STRUCTURED LOGGING with Winston: JSON lines in production (easy for log tools to parse), readable colours in development.
// Levels: error < warn < info < http < debug. Files: logs/app.log (everything) and logs/error.log (errors only).
const fs = require('fs');
const path = require('path');
const winston = require('winston');
const env = require('./env');

const { combine, timestamp, errors, json, colorize, printf } = winston.format;
const pretty = printf(({ level, message, timestamp: ts, ...meta }) => {
  const rest = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
  return `${ts} ${level}: ${message}${rest}`;
});

const transports = [new winston.transports.Console({
  silent: env.NODE_ENV === 'test',
  format: env.NODE_ENV === 'production' ? json() : combine(colorize(), pretty),
})];

if (env.LOG_TO_FILE) {
  try {
    fs.mkdirSync(env.LOG_DIR, { recursive: true });
    transports.push(new winston.transports.File({ filename: path.join(env.LOG_DIR, 'app.log'), maxsize: 5 * 1024 * 1024, maxFiles: 3 }));
    transports.push(new winston.transports.File({ filename: path.join(env.LOG_DIR, 'error.log'), level: 'error', maxsize: 5 * 1024 * 1024, maxFiles: 3 }));
  } catch (e) { console.warn('[WARN] log files disabled:', e.message); }
}

const logger = winston.createLogger({
  level: env.LOG_LEVEL,
  defaultMeta: { service: 'mediconnect-api' },
  format: combine(timestamp(), errors({ stack: true }), json()),
  transports,
});

module.exports = logger;
