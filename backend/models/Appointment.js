// APPOINTMENT MODEL: patient (User) aur doctor (Doctor) ko REFERENCE karta hai, prescription EMBEDDED hai.
const mongoose = require('mongoose');
const { ConflictError } = require('../utils/errors');

const prescriptionSchema = new mongoose.Schema({
  diagnosis: { type: String, required: [true, 'Diagnosis is required'], trim: true },
  medicines: {
    type: [{ name: { type: String, required: [true, 'Medicine name is required'] }, dosage: { type: String, required: [true, 'Dosage is required'] }, duration: { type: String, default: '' } }],
    validate: [(v) => v.length > 0, 'Add at least one medicine'],
  },
  advice: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now },
}, { _id: false });

const SLOT_HOLDING = ['pending', 'confirmed', 'completed']; // cancelled/rejected slot ko free kar dete hain

const appointmentSchema = new mongoose.Schema({
  patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', required: true },
  date: { type: String, required: [true, 'Date is required'], match: [/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'] },
  slot: { type: String, required: [true, 'Slot is required'], match: [/^([01]\d|2[0-3]):[0-5]\d$/, 'Slot must be HH:MM'] },
  reason: { type: String, required: [true, 'Reason is required'], trim: true, minlength: [5, 'Reason must be at least 5 characters'], maxlength: [300, 'Reason must be under 300 characters'] },
  status: { type: String, enum: ['pending', 'confirmed', 'completed', 'cancelled', 'rejected'], default: 'pending' },
  notes: { type: String, default: '', maxlength: 500 },       // doctor ke notes
  holdsSlot: { type: Boolean, default: true },                // internal: index ke liye
  prescription: { type: prescriptionSchema, default: undefined },
}, { timestamps: true, toJSON: { virtuals: true, transform: (d, r) => { delete r.__v; delete r._id; delete r.holdsSlot; return r; } } });

// ---- INDEXES ----
// UNIQUE + PARTIAL COMPOUND INDEX: ek doctor, ek date, ek slot par sirf EK active appointment. Ye DATABASE level par duplicate booking rokta hai.
appointmentSchema.index({ doctor: 1, date: 1, slot: 1 }, { unique: true, partialFilterExpression: { holdsSlot: true } });
appointmentSchema.index({ patient: 1, date: -1 });
appointmentSchema.index({ doctor: 1, status: 1, date: 1 });

// ---- pre('validate') hook: status se holdsSlot nikalna ----
appointmentSchema.pre('validate', function () { this.holdsSlot = SLOT_HOLDING.includes(this.status); });

// ---- ERROR-HANDLING post hook: duplicate key => 409 ----
appointmentSchema.post('save', function (err, doc, next) {
  next(err.code === 11000 ? new ConflictError('This slot was just booked by someone else. Please pick another.') : err);
});

// ---- VIRTUAL ----
appointmentSchema.virtual('isUpcoming').get(function () {
  return ['pending', 'confirmed'].includes(this.status) && this.date >= new Date().toLocaleDateString('en-CA');
});

// ---- STATICS ----
appointmentSchema.statics.isSlotFree = async function (doctorId, date, slot) {
  return (await this.countDocuments({ doctor: doctorId, date, slot, holdsSlot: true })) === 0;
};
// AGGREGATION: status ke hisaab se count (optional filter ke saath)
appointmentSchema.statics.statusStats = function (match = {}) {
  return this.aggregate([{ $match: match }, { $group: { _id: '$status', count: { $sum: 1 } } }, { $sort: { count: -1 } }]);
};

module.exports = mongoose.model('Appointment', appointmentSchema);
