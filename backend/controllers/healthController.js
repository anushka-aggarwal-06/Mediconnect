const mongoose = require('mongoose');
const env = require('../config/env');
const cache = require('../config/cache');

const started = Date.now();

// GET /api/health - liveness (used by Docker HEALTHCHECK and the load balancer)
exports.health = (req, res) => res.json({ success: true, message: 'MediConnect API is running', uptimeSeconds: Math.round((Date.now() - started) / 1000), env: env.NODE_ENV });

// GET /api/health/ready - readiness: is the database connected? (503 tells the orchestrator not to send traffic yet)
exports.ready = async (req, res) => {
  const dbUp = mongoose.connection.readyState === 1;
  const c = await cache.info();
  res.status(dbUp ? 200 : 503).json({ success: dbUp, database: dbUp ? 'connected' : 'down', cache: c.mode, cacheHitRate: c.hitRate, uptimeSeconds: Math.round((Date.now() - started) / 1000), memoryMb: Math.round(process.memoryUsage().rss / 1048576) });
};
