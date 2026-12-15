const fs = require('fs/promises');
const mongoose = require('mongoose');
const asyncHandler = require('../utils/asyncHandler');
const { BadRequestError, NotFoundError, ForbiddenError } = require('../utils/errors');
const { parsePagination, buildMeta } = require('../utils/pagination');
const { MedicalDocument, Appointment, Doctor } = require('../models');
const audit = require('../services/auditService');

// POST /api/documents  (multipart: file, title, appointment?)
exports.upload = asyncHandler(async (req, res) => {
  if (!req.file) throw new BadRequestError('Please choose a file (field name: file)');
  const removeFile = () => fs.unlink(req.file.path).catch(() => {});
  try {
    const { title, appointment } = req.body;
    if (appointment) {
      if (!mongoose.isValidObjectId(appointment)) throw new BadRequestError('Invalid appointment id');
      if (!(await Appointment.exists({ _id: appointment, patient: req.user._id }))) throw new BadRequestError('You can only attach a file to your own appointment');
    }
    const doc = await MedicalDocument.create({
      patient: req.user._id, appointment: appointment || null, title: title || req.file.originalname,
      originalName: req.file.originalname, filename: req.file.filename, mimeType: req.file.mimetype, size: req.file.size, uploadedBy: req.user._id,
    });
    await audit.record(req, 'document.upload', 'document', doc.id);
    res.status(201).json({ success: true, document: doc });
  } catch (err) { await removeFile(); throw err; } // validation fail => uploaded file bhi hata do
});

// GET /api/documents/my
exports.mine = asyncHandler(async (req, res) => {
  const page = parsePagination(req.query);
  const filter = { patient: req.user._id };
  const [documents, total] = await Promise.all([
    MedicalDocument.find(filter).sort({ createdAt: -1 }).skip(page.skip).limit(page.limit).populate('appointment', 'date slot status'),
    MedicalDocument.countDocuments(filter),
  ]);
  res.json({ success: true, documents, pagination: buildMeta(page, total) });
});

// Kaun file dekh sakta hai: owner patient, admin, ya wo doctor jiske appointment se ye file attach hai
async function canAccess(user, doc) {
  if (user.role === 'admin' || doc.patient.equals(user._id)) return true;
  if (user.role === 'doctor' && doc.appointment) {
    const profile = await Doctor.findOne({ user: user._id });
    return !!profile && !!(await Appointment.exists({ _id: doc.appointment, doctor: profile._id }));
  }
  return false;
}

// GET /api/documents/:id/download  (authorized download; static folder nahi)
exports.download = asyncHandler(async (req, res) => {
  const doc = await MedicalDocument.findById(req.params.id);
  if (!doc) throw new NotFoundError('Document not found');
  const allowed = await canAccess(req.user, doc);
  await audit.record(req, allowed ? 'document.download' : 'document.download.denied', 'document', doc.id, { owner: String(doc.patient) });
  if (!allowed) throw new ForbiddenError('You cannot access this document');
  res.download(doc.filePath, doc.originalName); // streams the file with fs under the hood
});

// DELETE /api/documents/:id
exports.remove = asyncHandler(async (req, res) => {
  const doc = await MedicalDocument.findById(req.params.id);
  if (!doc) throw new NotFoundError('Document not found');
  if (req.user.role !== 'admin' && !doc.patient.equals(req.user._id)) throw new ForbiddenError('This is not your document');
  await audit.record(req, 'document.delete', 'document', doc.id);
  await doc.deleteOne(); // pre('deleteOne') hook removes the file from disk
  res.json({ success: true, message: 'Document deleted' });
});
