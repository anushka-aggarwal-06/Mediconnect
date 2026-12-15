// All environment variables in one place. dotenv reads the .env file (secrets never go in code).
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });

const num = (v, d) => (Number.isFinite(Number(v)) && v !== undefined && v !== '' ? Number(v) : d);
const bool = (v, d) => (v === undefined || v === '' ? d : ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase()));

const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: process.env.PORT || 5001,
  MONGODB_URI: process.env.MONGODB_URI || '',
  JWT_SECRET: process.env.JWT_SECRET || '',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '1d',
  CLIENT_URL: process.env.CLIENT_URL || 'http://localhost:5173',
  MAX_UPLOAD_MB: num(process.env.MAX_UPLOAD_MB, 5),
  UPLOAD_DIR: path.join(__dirname, '../uploads'),

  // --- logging (Winston + Morgan) ---
  LOG_LEVEL: process.env.LOG_LEVEL || (process.env.NODE_ENV === 'production' ? 'info' : 'debug'),
  LOG_DIR: process.env.LOG_DIR || path.join(__dirname, '../logs'),
  LOG_TO_FILE: bool(process.env.LOG_TO_FILE, process.env.NODE_ENV !== 'test'),

  // --- cache (Redis, falls back to in-memory when REDIS_URL is empty) ---
  REDIS_URL: process.env.REDIS_URL || '',
  CACHE_TTL_SECONDS: num(process.env.CACHE_TTL_SECONDS, 60),

  // --- security / privacy ---
  ENCRYPTION_KEY: process.env.ENCRYPTION_KEY || '',          // 64 hex chars (32 bytes) or any long secret
  PDF_SIGNING_SECRET: process.env.PDF_SIGNING_SECRET || '',  // signs prescriptions (HMAC-SHA256)
  AUDIT_RETENTION_DAYS: num(process.env.AUDIT_RETENTION_DAYS, 365),
  RATE_LIMIT_WINDOW_SECONDS: num(process.env.RATE_LIMIT_WINDOW_SECONDS, 60),
  RATE_LIMIT_MAX: num(process.env.RATE_LIMIT_MAX, 200),
  AUTH_RATE_LIMIT_MAX: num(process.env.AUTH_RATE_LIMIT_MAX, 20),

  // --- booking rules ---
  HOLD_MINUTES: num(process.env.HOLD_MINUTES, 5),            // how long a slot is held while the patient pays
  MAX_RESCHEDULES: num(process.env.MAX_RESCHEDULES, 2),
  PLATFORM_FEE_PERCENT: num(process.env.PLATFORM_FEE_PERCENT, 10),

  // --- payments (mock works with no keys; razorpay needs both keys) ---
  PAYMENT_PROVIDER: process.env.PAYMENT_PROVIDER || 'mock',
  RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID || '',
  RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET || '',
  MOCK_PAYMENT_SECRET: process.env.MOCK_PAYMENT_SECRET || 'mock-gateway-secret',

  // --- video consultation (WebRTC) ---
  CONSULT_TOKEN_MINUTES: num(process.env.CONSULT_TOKEN_MINUTES, 15),
  CONSULT_EARLY_MINUTES: num(process.env.CONSULT_EARLY_MINUTES, 15),
  CONSULT_STRICT_WINDOW: bool(process.env.CONSULT_STRICT_WINDOW, process.env.NODE_ENV === 'production'),
  STUN_URLS: (process.env.STUN_URLS || 'stun:stun.l.google.com:19302').split(',').map((s) => s.trim()).filter(Boolean),
  TURN_URLS: (process.env.TURN_URLS || '').split(',').map((s) => s.trim()).filter(Boolean),
  TURN_USERNAME: process.env.TURN_USERNAME || '',
  TURN_CREDENTIAL: process.env.TURN_CREDENTIAL || '',
  TURN_SECRET: process.env.TURN_SECRET || '',                // coturn static-auth-secret => short-lived credentials

  // --- notifications ---
  REMINDERS_ENABLED: bool(process.env.REMINDERS_ENABLED, process.env.NODE_ENV !== 'test'),
  SMTP_HOST: process.env.SMTP_HOST || '',
  SMTP_PORT: num(process.env.SMTP_PORT, 587),
  SMTP_USER: process.env.SMTP_USER || '',
  SMTP_PASS: process.env.SMTP_PASS || '',
  MAIL_FROM: process.env.MAIL_FROM || 'MediConnect <no-reply@mediconnect.local>',
  SMS_PROVIDER: process.env.SMS_PROVIDER || 'mock',          // mock | twilio | msg91
  TWILIO_SID: process.env.TWILIO_SID || '',
  TWILIO_TOKEN: process.env.TWILIO_TOKEN || '',
  TWILIO_FROM: process.env.TWILIO_FROM || '',
  MSG91_AUTH_KEY: process.env.MSG91_AUTH_KEY || '',
  MSG91_TEMPLATE_ID: process.env.MSG91_TEMPLATE_ID || '',
  NOTIFY_SERVICE_URL: process.env.NOTIFY_SERVICE_URL || '',  // notification microservice (via the gateway)
  PUBLIC_URL: process.env.PUBLIC_URL || 'http://localhost:5173',
};

const isProd = env.NODE_ENV === 'production';
if (!env.JWT_SECRET) {
  if (isProd) throw new Error('JWT_SECRET is required in production');
  env.JWT_SECRET = 'dev-only-secret-change-me';
  console.warn('[WARN] JWT_SECRET missing in .env - using a DEV-ONLY default.');
}
if (!env.ENCRYPTION_KEY) {
  if (isProd) throw new Error('ENCRYPTION_KEY is required in production (medical data is encrypted with it)');
  env.ENCRYPTION_KEY = 'dev-only-encryption-key-change-me';
}
if (!env.PDF_SIGNING_SECRET) {
  if (isProd) throw new Error('PDF_SIGNING_SECRET is required in production');
  env.PDF_SIGNING_SECRET = 'dev-only-signing-secret-change-me';
}
if (isProd && env.PAYMENT_PROVIDER === 'mock') console.warn('[WARN] PAYMENT_PROVIDER=mock in production: payments are simulated.');
module.exports = env;
