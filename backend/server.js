// Entry point: DB connect hone ke baad hi server start hota hai.
const env = require('./config/env');
const { connectDB } = require('./config/db');
const models = require('./models');
const app = require('./app');

(async () => {
  try {
    await connectDB();
    await Promise.all(Object.values(models).map((m) => m.init())); // indexes ban jayein (unique slot index zaroori hai)
    const server = app.listen(env.PORT, () => console.log(`MediConnect API running on http://localhost:${env.PORT}`));
    server.on('error', (err) => {
      console.error(err.code === 'EADDRINUSE' ? `\nPort ${env.PORT} already in use. Change PORT in backend/.env and VITE proxy/URL in the frontend.` : err);
      process.exit(1);
    });
  } catch (err) {
    console.error('\nCould not start the server:', err.message);
    if (/ENOTFOUND|ECONNREFUSED|ServerSelection|bad auth|authentication/i.test(err.message + err.name)) {
      console.error('Check MONGODB_URI in backend/.env, your Atlas user/password, and that your IP is allowed in Atlas Network Access.');
    }
    process.exit(1);
  }
})();
