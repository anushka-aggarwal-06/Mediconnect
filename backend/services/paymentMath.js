// Pure payment helpers (no database): signature maths and the platform-fee split.
const crypto = require('crypto');

// Razorpay scheme: signature = HMAC_SHA256(order_id + "|" + payment_id, key_secret)
const expectedSignature = (orderId, paymentId, secret) => crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');

function verifySignature(orderId, paymentId, signature, secret) {
  const exp = Buffer.from(expectedSignature(orderId, paymentId, secret), 'hex');
  const got = Buffer.from(String(signature || ''), 'hex');
  return exp.length === got.length && crypto.timingSafeEqual(exp, got);   // constant-time compare
}

const split = (gross, feePercent) => {
  const platformFee = Math.round((gross * feePercent) / 100);
  return { gross, platformFee, doctorNet: gross - platformFee };
};

module.exports = { expectedSignature, verifySignature, split };
