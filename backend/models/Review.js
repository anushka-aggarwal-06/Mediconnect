// REVIEW MODEL: a patient rates a COMPLETED appointment once (unique on appointment). Doctor.rating is recomputed from these.
const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema({
  appointment: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', required: true, unique: true },
  doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', required: true, index: true },
  patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  stars: { type: Number, required: [true, 'Rating is required'], min: [1, 'Rating must be 1-5'], max: [5, 'Rating must be 1-5'], validate: [Number.isInteger, 'Rating must be a whole number'] },
  comment: { type: String, trim: true, maxlength: [300, 'Comment must be under 300 characters'], default: '' },
}, { timestamps: true, toJSON: { transform: (d, r) => { r.id = String(r._id); delete r._id; delete r.__v; return r; } } });

reviewSchema.statics.averageFor = async function (doctorId) {
  const [row] = await this.aggregate([{ $match: { doctor: doctorId } }, { $group: { _id: '$doctor', avg: { $avg: '$stars' }, count: { $sum: 1 } } }]);
  return row ? { avg: Math.round(row.avg * 10) / 10, count: row.count } : { avg: null, count: 0 };
};

module.exports = mongoose.model('Review', reviewSchema);
