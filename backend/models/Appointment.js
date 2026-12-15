// APPOINTMENT MODEL: references patient (User) and doctor (Doctor); the prescription is EMBEDDED.
// New in v3: held status (slot held while paying), UTC start/end instants, payment + refund fields, video room id,
// reminder flags, reschedule history and FIELD-LEVEL ENCRYPTION of medical text (reason, notes, prescription).
const mongoose = require('mongoose');
const { ConflictError } = require('../utils/errors');
const { zonedTimeToUtc } = require('../utils/timezone');
const { encryptedString, decrypt } = require('../utils/crypto');

const sub = { _id: false, toJSON: { getters: true }, toObject: { getters: true } };
const lenMax = (n, msg) => ({ validator: (v) => !v || decrypt(v).length <= n, message: msg });

const medicineSchema = new mongoose.Schema({
  name: encryptedString({ required: [true, 'Medicine name is required'] }),
  dosage: encryptedString({ required: [true, 'Dosage is required'] }),
  duration: encryptedString({ default: '' }),
}, sub);

const prescriptionSchema = new mongoose.Schema({
  diagnosis: encryptedString({ required: [true, 'Diagnosis is required'] }),
  medicines: { type: [medicineSchema], validate: [(v) => v.length > 0, 'Add at least one medicine'] },
  advice: encryptedString({ default: '' }),
  createdAt: { type: Date, default: Date.now },
  // digital signature (HMAC-SHA256). `code` is what the public verify page uses.
  signedAt: { type: Date },
  signature: { type: String },
  code: { type: String },
  signedBy: { type: String },       // snapshots, so the signature stays valid even if the doctor later edits their profile
  regNumber: { type: String },
  patientName: { type: String },
}, sub);

// held = slot reserved for a few minutes while the patient pays; it is released automatically if payment never arrives.
const SLOT_HOLDING = ['held', 'pending', 'confirmed', 'completed']; // cancelled/rejected free the slot

const appointmentSchema = new mongoose.Schema({
  patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', required: true },
  date: { type: String, required: [true, 'Date is required'], match: [/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'] },
  slot: { type: String, required: [true, 'Slot is required'], match: [/^([01]\d|2[0-3]):[0-5]\d$/, 'Slot must be HH:MM'] },
  reason: encryptedString({
    required: [true, 'Reason is required'],
    validate: [
      { validator: (v) => !v || decrypt(v).trim().length >= 5, message: 'Reason must be at least 5 characters' },
      lenMax(300, 'Reason must be under 300 characters'),
    ],
  }),
  status: { type: String, enum: ['held', 'pending', 'confirmed', 'completed', 'cancelled', 'rejected'], default: 'pending' },
  notes: encryptedString({ default: '', validate: [lenMax(500, 'Notes must be under 500 characters')] }), // doctor notes
  holdsSlot: { type: Boolean, default: true },                // internal: used by the unique index
  prescription: { type: prescriptionSchema, default: undefined },

  // ---- scheduling (time-zone safe) ----
  timezone: { type: String, default: 'Asia/Kolkata' },        // doctor's zone when booked
  slotMins: { type: Number, default: 30 },
  startAt: { type: Date },                                    // UTC instant, computed from date + slot + timezone
  endAt: { type: Date },
  slotRef: { type: mongoose.Schema.Types.ObjectId, ref: 'Slot', default: null },
  holdExpiresAt: { type: Date },
  mode: { type: String, enum: ['video', 'in-person'], default: 'video' },

  // ---- money ----
  fee: { type: Number, default: 0, min: 0 },                  // fee snapshot at booking time
  paymentStatus: { type: String, enum: ['unpaid', 'paid', 'refunded', 'partial_refund'], default: 'unpaid' },
  payment: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', default: null },
  cancelledBy: { type: String, enum: ['patient', 'doctor', 'admin', 'system'], default: undefined },
  cancelReason: { type: String, default: '' },
  refundAmount: { type: Number, default: 0 },

  // ---- video consultation ----
  roomId: { type: String, default: '' },
  consultStartedAt: { type: Date },
  consultEndedAt: { type: Date },

  // ---- reminders / reschedule / rating ----
  reminders: { h24: { type: Boolean, default: false }, h1: { type: Boolean, default: false } },
  rescheduleCount: { type: Number, default: 0 },
  history: { type: [{ _id: false, date: String, slot: String, changedAt: { type: Date, default: Date.now } }], default: [] },
  rated: { type: Boolean, default: false },
}, {
  timestamps: true,
  toJSON: { virtuals: true, getters: true, transform: (d, r) => { delete r.__v; delete r._id; delete r.holdsSlot; delete r.slotRef; delete r.history; if (r.prescription) delete r.prescription.signature; return r; } },
  toObject: { getters: true, virtuals: true },
});

// ---- INDEXES ----
// UNIQUE + PARTIAL COMPOUND INDEX: one doctor, one date, one slot => only ONE active appointment. The DATABASE enforces it.
appointmentSchema.index({ doctor: 1, date: 1, slot: 1 }, { unique: true, partialFilterExpression: { holdsSlot: true } });
appointmentSchema.index({ patient: 1, date: -1 });
appointmentSchema.index({ doctor: 1, status: 1, date: 1 });
appointmentSchema.index({ status: 1, startAt: 1 });                      // reminder job + hold expiry job
appointmentSchema.index({ 'prescription.code': 1 }, { unique: true, sparse: true });

// ---- pre('validate') hook: holdsSlot from status + UTC start/end from date, slot and time zone ----
appointmentSchema.pre('validate', function () {
  this.holdsSlot = SLOT_HOLDING.includes(this.status);
  if (this.date && this.slot && (!this.startAt || this.isModified('date') || this.isModified('slot') || this.isModified('timezone'))) {
    const ms = zonedTimeToUtc(this.date, this.slot, this.timezone);
    if (ms !== null) { this.startAt = new Date(ms); this.endAt = new Date(ms + (this.slotMins || 30) * 60000); }
  }
});

// ---- ERROR-HANDLING post hook: duplicate key => 409 ----
appointmentSchema.post('save', function (err, doc, next) {
  next(err.code === 11000 ? new ConflictError('This slot was just booked by someone else. Please pick another.') : err);
});

// ---- VIRTUALS ----
appointmentSchema.virtual('isUpcoming').get(function () {
  return ['held', 'pending', 'confirmed'].includes(this.status) && (this.startAt ? this.startAt.getTime() > Date.now() : this.date >= new Date().toLocaleDateString('en-CA'));
});
appointmentSchema.virtual('canJoinVideo').get(function () { return this.status === 'confirmed' && this.mode === 'video' && !!this.roomId; });

// ---- STATICS ----
appointmentSchema.statics.isSlotFree = async function (doctorId, date, slot) {
  return (await this.countDocuments({ doctor: doctorId, date, slot, holdsSlot: true })) === 0;
};
appointmentSchema.statics.statusStats = function (match = {}) {
  return this.aggregate([{ $match: match }, { $group: { _id: '$status', count: { $sum: 1 } } }, { $sort: { count: -1 } }]);
};

module.exports = mongoose.model('Appointment', appointmentSchema);
