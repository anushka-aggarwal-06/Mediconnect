// DELIVERY CHANNELS: email and SMS. Each channel first tries the separate notification MICROSERVICE (NOTIFY_SERVICE_URL, through the
// API gateway). If it is not configured or not reachable, the channel falls back to sending directly from this process.
const env = require('../config/env');
const logger = require('../config/logger');

async function viaService(body) {
  if (!env.NOTIFY_SERVICE_URL) return false;
  try {
    const res = await fetch(`${env.NOTIFY_SERVICE_URL}/notify`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(3000) });
    return res.ok;
  } catch (e) { logger.warn('notify_service_unreachable', { message: e.message }); return false; }
}

let transporter;
async function smtp() {
  if (transporter !== undefined) return transporter;
  try {
    const nodemailer = require('nodemailer');
    transporter = env.SMTP_HOST ? nodemailer.createTransport({ host: env.SMTP_HOST, port: env.SMTP_PORT, secure: env.SMTP_PORT === 465, auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined }) : null;
  } catch { transporter = null; }
  return transporter;
}

async function sendEmail({ to, subject, text }) {
  if (!to) return 'skipped';
  if (await viaService({ channel: 'email', to, subject, body: text })) return 'service';
  const t = await smtp();
  if (!t) { logger.info('email_mock', { to, subject }); return 'mock'; }
  await t.sendMail({ from: env.MAIL_FROM, to, subject, text });
  return 'smtp';
}

async function sendSms({ to, text }) {
  if (!to) return 'skipped';
  if (await viaService({ channel: 'sms', to, body: text })) return 'service';
  if (env.SMS_PROVIDER === 'twilio' && env.TWILIO_SID) {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_SID}/Messages.json`, {
      method: 'POST', signal: AbortSignal.timeout(8000),
      headers: { Authorization: `Basic ${Buffer.from(`${env.TWILIO_SID}:${env.TWILIO_TOKEN}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ To: `+91${to}`, From: env.TWILIO_FROM, Body: text }),
    });
    if (!res.ok) throw new Error(`Twilio responded ${res.status}`);
    return 'twilio';
  }
  if (env.SMS_PROVIDER === 'msg91' && env.MSG91_AUTH_KEY) {
    const res = await fetch('https://control.msg91.com/api/v5/flow/', {
      method: 'POST', signal: AbortSignal.timeout(8000), headers: { authkey: env.MSG91_AUTH_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ template_id: env.MSG91_TEMPLATE_ID, recipients: [{ mobiles: `91${to}`, message: text }] }),
    });
    if (!res.ok) throw new Error(`MSG91 responded ${res.status}`);
    return 'msg91';
  }
  logger.info('sms_mock', { to, text });
  return 'mock';
}

module.exports = { sendEmail, sendSms };
