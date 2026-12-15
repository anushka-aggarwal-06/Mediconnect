// Chat messages sent during a video consultation (kept so the conversation is part of the record). Text is encrypted.
const mongoose = require('mongoose');
const { encryptedString } = require('../utils/crypto');

const schema = new mongoose.Schema({
  appointment: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', required: true, index: true },
  sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  senderName: { type: String, default: '' },
  role: { type: String, enum: ['patient', 'doctor'], required: true },
  text: encryptedString({ required: true }),
  kind: { type: String, enum: ['text', 'file'], default: 'text' },
  documentId: { type: String, default: '' },
}, { timestamps: { createdAt: 'at', updatedAt: false }, toJSON: { getters: true, transform: (d, r) => { r.id = String(r._id); delete r._id; delete r.__v; return r; } } });

module.exports = mongoose.model('ConsultMessage', schema);
