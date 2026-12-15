// Entry point: the server starts only after the database is connected.
const http = require('http');
const env = require('./config/env');
const logger = require('./config/logger');
const cache = require('./config/cache');
const { connectDB, disconnectDB } = require('./config/db');
const models = require('./models');
const app = require('./app');
const notifications = require('./services/notificationService');
const reminders = require('./services/reminderJob');
const signaling = require('./sockets/signaling');

(async () => {
  try {
    await connectDB();
    await Promise.all(Object.values(models).map((m) => m.init())); // indexes are built (unique slot indexes are essential)
    cache.init();
    notifications.start();                                          // event listeners: in-app / email / SMS
    if (env.REMINDERS_ENABLED) reminders.start();                   // node-cron: reminders + hold expiry

    const server = http.createServer(app);
    const io = signaling.attach(server);                            // Socket.io shares the same port (WebRTC signalling)
    server.listen(env.PORT, () => logger.info('server_started', { port: env.PORT, env: env.NODE_ENV, cache: cache.enabled() }));
    server.on('error', (err) => {
      logger.error(err.code === 'EADDRINUSE' ? `Port ${env.PORT} already in use. Change PORT in backend/.env and the Vite proxy in the frontend.` : err.message);
      process.exit(1);
    });

    // GRACEFUL SHUTDOWN (Docker sends SIGTERM): stop accepting requests, close sockets, DB and Redis, then exit
    const shutdown = (signal) => {
      logger.info('shutdown_started', { signal });
      reminders.stop();
      io.close();
      server.close(async () => { await cache.close().catch(() => {}); await disconnectDB().catch(() => {}); process.exit(0); });
      setTimeout(() => process.exit(1), 10000).unref();
    };
    ['SIGTERM', 'SIGINT'].forEach((s) => process.on(s, () => shutdown(s)));
  } catch (err) {
    logger.error(`Could not start the server: ${err.message}`);
    if (/ENOTFOUND|ECONNREFUSED|ServerSelection|bad auth|authentication/i.test(err.message + err.name)) {
      logger.error('Check MONGODB_URI in backend/.env, your Atlas user/password, and that your IP is allowed in Atlas Network Access.');
    }
    process.exit(1);
  }
})();
