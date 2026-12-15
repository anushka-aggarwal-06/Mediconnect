// MEDICINE DATABASE used by the prescription form (autocomplete).
const mongoose = require('mongoose');

const medicineSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, unique: true },
  generic: { type: String, trim: true, default: '' },
  form: { type: String, enum: ['tablet', 'capsule', 'syrup', 'injection', 'cream', 'drops', 'inhaler', 'other'], default: 'tablet' },
  strength: { type: String, default: '' },
  category: { type: String, default: '' },
  defaultDosage: { type: String, default: '' },
}, { toJSON: { transform: (d, r) => { r.id = String(r._id); delete r._id; delete r.__v; return r; } } });

medicineSchema.index({ name: 'text', generic: 'text', category: 'text' });

module.exports = mongoose.model('Medicine', medicineSchema);
