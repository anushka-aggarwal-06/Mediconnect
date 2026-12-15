// FIELD-LEVEL ENCRYPTION (AES-256-GCM) using Node's built-in crypto module.
// Stored format:  enc:v1:<iv base64>:<auth tag base64>:<cipher base64>
// GCM also authenticates the data, so tampering with the stored text makes decryption fail.
const crypto = require('crypto');
const env = require('../config/env');

const PREFIX = 'enc:v1:';
let keyCache;
function getKey() {
  if (keyCache) return keyCache;
  const k = env.ENCRYPTION_KEY;
  keyCache = /^[0-9a-fA-F]{64}$/.test(k) ? Buffer.from(k, 'hex') : crypto.createHash('sha256').update(k).digest();
  return keyCache;
}

const isEncrypted = (v) => typeof v === 'string' && v.startsWith(PREFIX);

function encrypt(plain) {
  if (typeof plain !== 'string' || plain === '' || isEncrypted(plain)) return plain;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return `${PREFIX}${iv.toString('base64')}:${cipher.getAuthTag().toString('base64')}:${data.toString('base64')}`;
}

function decrypt(stored) {
  if (!isEncrypted(stored)) return stored;       // legacy / plain values pass through
  try {
    const [iv, tag, data] = stored.slice(PREFIX.length).split(':').map((p) => Buffer.from(p, 'base64'));
    const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return '[unreadable: wrong key or tampered data]';
  }
}

// Mongoose helper: { type: String, get: decrypt, set: encrypt }.
// Encrypted on the way IN (setter), decrypted on the way OUT (getter). The database only ever sees cipher text.
const encryptedString = (extra = {}) => ({ type: String, set: encrypt, get: decrypt, ...extra });

module.exports = { encrypt, decrypt, isEncrypted, encryptedString };
