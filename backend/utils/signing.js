// DIGITAL SIGNATURE for prescriptions (HMAC-SHA256 with a server-side secret) + room/TURN helpers.
// Anyone can ask the server "is code MC-XXXX genuine?" - the server recomputes the signature from the stored data.
const crypto = require('crypto');
const env = require('../config/env');

const canonical = (p) => JSON.stringify({
  appointment: String(p.appointment), doctor: p.doctor || '', regNumber: p.regNumber || '', patient: p.patient || '',
  diagnosis: p.diagnosis || '', advice: p.advice || '', signedAt: new Date(p.signedAt).toISOString(),
  medicines: (p.medicines || []).map((m) => [m.name || '', m.dosage || '', m.duration || '']),
});

const sign = (payload, secret = env.PDF_SIGNING_SECRET) => crypto.createHmac('sha256', secret).update(canonical(payload)).digest('hex');
const codeFromSignature = (sig) => `MC-${sig.slice(0, 12).toUpperCase()}`;

function verify(payload, signature, secret = env.PDF_SIGNING_SECRET) {
  const expected = Buffer.from(sign(payload, secret), 'hex');
  const given = Buffer.from(String(signature || ''), 'hex');
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

// coturn "REST API" style short-lived credentials: username = "<expiry-unix>:<userId>", credential = base64(HMAC-SHA1(secret, username))
function turnCredentials(userId, secret = env.TURN_SECRET, ttlSeconds = 3600, now = Date.now()) {
  const username = `${Math.floor(now / 1000) + ttlSeconds}:${userId}`;
  return { username, credential: crypto.createHmac('sha1', secret).update(username).digest('base64') };
}

function iceServers(userId) {
  const servers = env.STUN_URLS.length ? [{ urls: env.STUN_URLS }] : [];
  if (env.TURN_URLS.length) {
    if (env.TURN_SECRET) servers.push({ urls: env.TURN_URLS, ...turnCredentials(userId) });
    else if (env.TURN_USERNAME) servers.push({ urls: env.TURN_URLS, username: env.TURN_USERNAME, credential: env.TURN_CREDENTIAL });
  }
  return servers;
}

module.exports = { canonical, sign, verify, codeFromSignature, turnCredentials, iceServers };
