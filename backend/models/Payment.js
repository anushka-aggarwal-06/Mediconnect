// PAYMENT MODEL: one record per gateway order. Signature is verified on the server before an appointment is confirmed.
const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema({
  appointment: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', required: true, index: true },
  patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', required: true },
  amount: { type: Number, required: true, min: 0 },         // rupees
  platformFee: { type: Number, default: 0 },
  doctorNet: { type: Number, default: 0 },
  currency: { type: String, default: 'INR' },
  provider: { type: String, enum: ['mock', 'razorpay'], default: 'mock' },
  orderId: { type: String, required: true, unique: true },
  paymentId: { type: String, default: '' },
  signature: { type: String, default: '' },
  status: { type: String, enum: ['created', 'paid', 'failed', 'refunded', 'partial_refund'], default: 'created' },
  refundAmount: { type: Number, default: 0 },
  refundedAt: { type: Date },
  paidAt: { type: Date },
}, { timestamps: true, toJSON: { transform: (d, r) => { r.id = String(r._id); delete r._id; delete r.__v; delete r.signature; return r; } } });

paymentSchema.index({ patient: 1, createdAt: -1 });
paymentSchema.index({ doctor: 1, status: 1, paidAt: -1 });

module.exports = mongoose.model('Payment', paymentSchema);
