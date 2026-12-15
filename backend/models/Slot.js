// SLOT MODEL: one document per bookable time. This collection is the CONCURRENCY CONTROL point.
//  - compound UNIQUE index {doctor, startAt}: the same slot can never exist twice
//  - status changes use atomic compare-and-set (findOneAndUpdate with { status: 'open' } in the filter), so when two
//    patients click the same slot at the same millisecond exactly ONE update matches; the other gets null => 409.
const mongoose = require('mongoose');

const slotSchema = new mongoose.Schema({
  doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', required: true, index: true },
  startAt: { type: Date, required: true, index: true },
  endAt: { type: Date, required: true },
  date: { type: String, required: true },          // doctor-local calendar date
  time: { type: String, required: true },          // doctor-local HH:MM
  status: { type: String, enum: ['open', 'held', 'booked', 'blocked'], default: 'open' },
  blockReason: { type: String, enum: ['', 'leave', 'unavailable'], default: '' },
  heldBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  holdExpiresAt: { type: Date, default: null },
  appointment: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', default: null },
}, { timestamps: true });

slotSchema.index({ doctor: 1, startAt: 1 }, { unique: true });
slotSchema.index({ doctor: 1, date: 1, status: 1 });
slotSchema.index({ status: 1, holdExpiresAt: 1 });

module.exports = mongoose.model('Slot', slotSchema);
