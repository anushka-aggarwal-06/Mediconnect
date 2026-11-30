// Saare environment variables ek jagah. dotenv .env file padhta hai (secrets code me nahi likhte).
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });

const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: process.env.PORT || 5001,
  MONGODB_URI: process.env.MONGODB_URI || '',
  JWT_SECRET: process.env.JWT_SECRET || '',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '1d',
  CLIENT_URL: process.env.CLIENT_URL || 'http://localhost:5173',
  MAX_UPLOAD_MB: Number(process.env.MAX_UPLOAD_MB) || 5,
  UPLOAD_DIR: path.join(__dirname, '../uploads'),
};

if (!env.JWT_SECRET) {
  if (env.NODE_ENV === 'production') throw new Error('JWT_SECRET is required in production');
  env.JWT_SECRET = 'dev-only-secret-change-me';
  console.warn('[WARN] JWT_SECRET missing in .env - using a DEV-ONLY default.');
}
module.exports = env;
