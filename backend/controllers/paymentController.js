const asyncHandler = require('../utils/asyncHandler');
const { BadRequestError, NotFoundError, ForbiddenError } = require('../utils/errors');
const { parsePagination, buildMeta } = require('../utils/pagination');
const { Appointment, Payment } = require('../models');
const payments = require('../services/paymentService');
const slotService = require('../services/slotService');
const env = require('../config/env');

// GET /api/payments/config - what the checkout screen needs to know
exports.config = (req, res) => res.json({ success: true, provider: payments.provider(), holdMinutes: env.HOLD_MINUTES, currency: 'INR' });

// POST /api/payments/order  { appointmentId }  -> creates a gateway order for a HELD appointment (owner only)
exports.createOrder = asyncHandler(async (req, res) => {
  await slotService.expireHolds();
  const appt = await Appointment.findById(req.body.appointmentId);
  if (!appt) throw new NotFoundError('Appointment not found');
  if (!appt.patient.equals(req.user._id)) throw new ForbiddenError('This is not your appointment');
  if (appt.status !== 'held') throw new BadRequestError('Your slot hold has expired or the booking is already processed');
  if (appt.fee <= 0) throw new BadRequestError('This consultation is free. Confirm it directly.');
  const existing = await Payment.findOne({ appointment: appt._id, status: 'created' });
  if (existing) return res.json({ success: true, order: { id: existing.orderId, amount: existing.amount, currency: existing.currency, provider: existing.provider, keyId: existing.provider === 'razorpay' ? env.RAZORPAY_KEY_ID : undefined } });
  const { order } = await payments.createOrder(appt);
  res.status(201).json({ success: true, order });
});

// POST /api/payments/mock/pay  { orderId } - the FAKE gateway (only exists when PAYMENT_PROVIDER=mock)
exports.mockPay = asyncHandler(async (req, res) => {
  if (payments.provider() !== 'mock') throw new NotFoundError('Route not found');
  res.json({ success: true, ...(await payments.mockPay(req.body.orderId, req.user._id)) });
});

// GET /api/payments/my
exports.mine = asyncHandler(async (req, res) => {
  const page = parsePagination(req.query);
  const filter = { patient: req.user._id, status: { $ne: 'created' } };
  const [rows, total] = await Promise.all([Payment.find(filter).sort({ createdAt: -1 }).skip(page.skip).limit(page.limit), Payment.countDocuments(filter)]);
  res.json({ success: true, payments: rows, pagination: buildMeta(page, total) });
});
