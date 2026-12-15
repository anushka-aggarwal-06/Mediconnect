// DOCTOR MODEL: User ko REFERENCE karta hai (1-to-1), availability EMBEDDED hai.
//  Referencing: user data alag collection me rehta hai (login, password) - doctor profile alag.
//  Embedding: availability sirf isi doctor ki hoti hai, isliye usi document ke andar rakhi.
const mongoose = require('mongoose');
const { TIME_RE } = require('../utils/validators');
const { isValidTimeZone } = require('../utils/timezone');

const availabilitySchema = new mongoose.Schema({
  day: { type: Number, min: [0, 'day must be 0-6'], max: [6, 'day must be 0-6'], required: true }, // 0 = Sunday
  slots: [{ type: String, match: [TIME_RE, 'Slots must be in HH:MM format'] }],
}, { _id: false });

const doctorSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  specialization: { type: String, required: [true, 'Specialization is required'], trim: true },
  experience: { type: Number, min: [0, 'Experience cannot be negative'], max: [60, 'Experience must be at most 60 years'], default: 0 },
  fee: { type: Number, required: [true, 'Fee is required'], min: [0, 'Fee cannot be negative'] },
  hospital: { type: String, required: [true, 'Hospital is required'], trim: true },
  bio: { type: String, maxlength: [500, 'Bio must be under 500 characters'], default: '' },
  rating: { type: Number, min: 0, max: 5, default: 4.5 },
  ratingCount: { type: Number, min: 0, default: 0 },
  // ---- v3: professional details + scheduling rules ----
  qualifications: { type: String, trim: true, maxlength: 200, default: '' },
  regNumber: { type: String, trim: true, maxlength: 40, default: '' },          // medical council registration number
  city: { type: String, trim: true, maxlength: 60, default: '' },
  languages: { type: [{ type: String, trim: true }], default: ['English', 'Hindi'] },
  timezone: { type: String, default: 'Asia/Kolkata', validate: [isValidTimeZone, 'Time zone must be a valid IANA name, e.g. Asia/Kolkata'] },
  slotMins: { type: Number, min: [5, 'Slot length must be 5-180 minutes'], max: [180, 'Slot length must be 5-180 minutes'], default: 30 },
  bufferMins: { type: Number, min: [0, 'Buffer must be 0-60 minutes'], max: [60, 'Buffer must be 0-60 minutes'], default: 0 },
  rules: { type: [{ _id: false, day: { type: Number, min: 0, max: 6, required: true }, startTime: { type: String, match: TIME_RE }, endTime: { type: String, match: TIME_RE } }], default: [] }, // recurring weekly rules
  leaves: { type: [{ _id: false, date: { type: String, match: [/^\d{4}-\d{2}-\d{2}$/, 'Leave date must be YYYY-MM-DD'] }, reason: { type: String, default: '' } }], default: [] },
  availability: { type: [availabilitySchema], default: [] },
  isActive: { type: Boolean, default: true },
}, { timestamps: true, toJSON: { virtuals: true, transform: (d, r) => { delete r.__v; delete r._id; return r; } } });

// ---- INDEXES (performance) ----
doctorSchema.index({ specialization: 1, fee: 1 });          // COMPOUND index: filter + sort by fee
doctorSchema.index({ isActive: 1, specialization: 1 });
doctorSchema.index({ city: 1, rating: -1 });
doctorSchema.index({ specialization: 'text', hospital: 'text', bio: 'text' }); // TEXT index

// ---- pre('validate') hook: availability ko saaf karna (din sort, duplicate slots hatana) ----
doctorSchema.pre('validate', function () {
  const byDay = new Map();
  for (const a of this.availability) {
    const set = byDay.get(a.day) || new Set();
    a.slots.forEach((s) => set.add(s));
    byDay.set(a.day, set);
  }
  this.availability = [...byDay.entries()].sort((a, b) => a[0] - b[0]).map(([day, set]) => ({ day, slots: [...set].sort() }));
});

// ---- VIRTUAL ----
// (availability || []) : populate me select se field na aaye to bhi crash na ho
doctorSchema.virtual('availableDays').get(function () { return (this.availability || []).filter((a) => a.slots.length).map((a) => a.day); });

// Leave dates: a doctor on leave has no slots that day
doctorSchema.methods.isOnLeave = function (dateStr) { return (this.leaves || []).some((l) => l.date === dateStr); };

// ---- INSTANCE METHOD ----
doctorSchema.methods.slotsForDay = function (dayNumber) {
  const entry = (this.availability || []).find((a) => a.day === dayNumber);
  return entry ? entry.slots : [];
};

// ---- STATIC ----
doctorSchema.statics.specializations = function () { return this.distinct('specialization', { isActive: true }); };

module.exports = mongoose.model('Doctor', doctorSchema);
