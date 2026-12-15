// MEDICAL DOCUMENT MODEL: patient ki uploaded file ka metadata. File khud disk (uploads/documents) par rehti hai.
const mongoose = require('mongoose');
const fs = require('fs/promises');
const path = require('path');
const { UPLOAD_DIR } = require('../config/env');

const documentSchema = new mongoose.Schema({
  patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  appointment: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', default: null },
  uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },   // patient, or the doctor who shared it during a consultation
  title: { type: String, required: [true, 'Title is required'], trim: true, minlength: [2, 'Title must be at least 2 characters'], maxlength: 100 },
  originalName: { type: String, required: true },
  filename: { type: String, required: true },
  mimeType: { type: String, required: true },
  size: { type: Number, required: true, min: 1 },
}, { timestamps: true, toJSON: { virtuals: true, transform: (d, r) => { delete r.__v; delete r._id; delete r.filename; return r; } } });

documentSchema.index({ patient: 1, createdAt: -1 });

documentSchema.virtual('sizeLabel').get(function () {
  return this.size > 1048576 ? `${(this.size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(this.size / 1024))} KB`;
});
documentSchema.virtual('filePath').get(function () { return path.join(UPLOAD_DIR, 'documents', this.filename); });

// ---- pre('deleteOne') DOCUMENT middleware: record delete hone se pehle disk se file bhi hatao ----
documentSchema.pre('deleteOne', { document: true, query: false }, async function () {
  await fs.unlink(this.filePath).catch((e) => { if (e.code !== 'ENOENT') throw e; });
});

module.exports = mongoose.model('MedicalDocument', documentSchema);
