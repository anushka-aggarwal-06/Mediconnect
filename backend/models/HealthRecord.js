// PATIENT HEALTH RECORD VAULT: allergies, chronic conditions, history notes. The sensitive text is ENCRYPTED at field level,
// so even someone with direct database access sees only cipher text.
const mongoose = require('mongoose');
const { encryptedString } = require('../utils/crypto');

const sub = { _id: false, toJSON: { getters: true }, toObject: { getters: true } };

const healthRecordSchema = new mongoose.Schema({
  patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  bloodGroup: { type: String, enum: ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'], default: '' },
  allergies: { type: [new mongoose.Schema({ name: encryptedString({ required: [true, 'Allergy name is required'] }), severity: { type: String, enum: ['mild', 'moderate', 'severe'], default: 'mild' } }, sub)], default: [] },
  conditions: { type: [new mongoose.Schema({ name: encryptedString({ required: [true, 'Condition name is required'] }), since: { type: String, default: '' } }, sub)], default: [] },
  history: encryptedString({ default: '' }),                // free-text medical history
  emergencyContact: { name: { type: String, default: '' }, phone: { type: String, default: '', match: [/^(\d{10})?$/, 'Emergency phone must be 10 digits'] } },
}, { timestamps: true, toJSON: { virtuals: true, getters: true, transform: (d, r) => { delete r.__v; delete r._id; return r; } }, toObject: { getters: true } });

module.exports = mongoose.model('HealthRecord', healthRecordSchema);
