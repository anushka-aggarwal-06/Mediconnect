// PAYMENT SERVICE. Two providers behind one interface:
//   mock     - works with no account (a fake gateway signs the payment with MOCK_PAYMENT_SECRET) - used for the demo/tests
//   razorpay - real orders/refunds via the Razorpay REST API (needs RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET)
// The browser can NEVER mark a payment as paid: the server verifies the gateway signature (HMAC) first.
const crypto = require('crypto');
const env = require('../config/env');
const logger = require('../config/logger');
const { Payment } = require('../models');
const { BadRequestError, NotFoundError, AppError } = require('../utils/errors');
const { expectedSignature, verifySignature, split } = require('./paymentMath');

const provider = () => (env.PAYMENT_PROVIDER === 'razorpay' && env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET ? 'razorpay' : 'mock');
const secret = (p) => (p === 'razorpay' ? env.RAZORPAY_KEY_SECRET : env.MOCK_PAYMENT_SECRET);
const rzAuth = () => `Basic ${Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64')}`;

async function rzCall(path, body) {
  const res = await fetch(`https://api.razorpay.com/v1${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: rzAuth() }, body: JSON.stringify(body), signal: AbortSignal.timeout(10000) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { logger.error('razorpay_error', { path, status: res.status, error: data.error }); throw new AppError(`Payment gateway error: ${data.error?.description || res.status}`, 502); }
  return data;
}

// Step 1: create an order for a HELD appointment
async function createOrder(appt) {
  const p = provider();
  const { gross, platformFee, doctorNet } = split(appt.fee, env.PLATFORM_FEE_PERCENT);
  let orderId;
  if (p === 'razorpay') orderId = (await rzCall('/orders', { amount: gross * 100, currency: 'INR', receipt: String(appt._id).slice(-20) })).id;
  else orderId = `order_mock_${crypto.randomBytes(8).toString('hex')}`;
  const payment = await Payment.create({ appointment: appt._id, patient: appt.patient, doctor: appt.doctor, amount: gross, platformFee, doctorNet, provider: p, orderId });
  return { payment, order: { id: orderId, amount: gross, currency: 'INR', provider: p, keyId: p === 'razorpay' ? env.RAZORPAY_KEY_ID : undefined } };
}

// The fake gateway: returns the payment id + signature that a real gateway would send to the browser after paying.
async function mockPay(orderId, patientId) {
  const payment = await Payment.findOne({ orderId, patient: patientId });
  if (!payment || payment.provider !== 'mock') throw new NotFoundError('Order not found');
  if (payment.status !== 'created') throw new BadRequestError('This order is already processed');
  const paymentId = `pay_mock_${crypto.randomBytes(8).toString('hex')}`;
  return { orderId, paymentId, signature: expectedSignature(orderId, paymentId, secret('mock')) };
}

// Step 2 (inside confirm): check the signature
function assertSignature(payment, { paymentId, signature }) {
  if (!paymentId || !signature) throw new BadRequestError('paymentId and signature are required');
  if (!verifySignature(payment.orderId, paymentId, signature, secret(payment.provider))) throw new BadRequestError('Payment signature is invalid');
}

// Refund (full or partial). amount 0 = nothing refunded, the payment stays "paid".
async function refund(appt, amount) {
  const payment = appt.payment ? await Payment.findById(appt.payment) : null;
  if (!payment || payment.status !== 'paid' || amount <= 0) return { refunded: 0 };
  if (payment.provider === 'razorpay' && payment.paymentId) await rzCall(`/payments/${payment.paymentId}/refund`, { amount: amount * 100 });
  payment.refundAmount = amount;
  payment.refundedAt = new Date();
  payment.status = amount >= payment.amount ? 'refunded' : 'partial_refund';
  await payment.save();
  appt.paymentStatus = payment.status === 'refunded' ? 'refunded' : 'partial_refund';
  appt.refundAmount = amount;
  return { refunded: amount, status: payment.status };
}

module.exports = { provider, createOrder, mockPay, assertSignature, refund };
