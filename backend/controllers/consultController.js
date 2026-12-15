const fs = require('fs/promises');
const asyncHandler = require('../utils/asyncHandler');
const { BadRequestError } = require('../utils/errors');
const { MedicalDocument, ConsultMessage } = require('../models');
const consult = require('../services/consultService');
const audit = require('../services/auditService');

// POST /api/consults/:id/token -> short-lived room token + ICE (STUN/TURN) servers. Only the patient or doctor of this appointment.
exports.token = asyncHandler(async (req, res) => {
  const { appointment, ...out } = await consult.issueToken(req.user, req.params.id);
  await audit.record(req, 'consult.token', 'appointment', appointment.id, { role: out.role });
  res.json({ success: true, ...out, appointmentId: appointment.id });
});

// POST /api/consults/:id/files (multipart "file") - either person can share a file during the call; it is stored in the PATIENT's record
exports.uploadFile = asyncHandler(async (req, res) => {
  if (!req.file) throw new BadRequestError('Please choose a file (field name: file)');
  try {
    const { appt } = await consult.loadForUser(req.user, req.params.id);
    if (appt.status !== 'confirmed' && appt.status !== 'completed') throw new BadRequestError('Files can be shared only in confirmed consultations');
    const doc = await MedicalDocument.create({
      patient: appt.patient, appointment: appt._id, uploadedBy: req.user._id, title: req.body.title || req.file.originalname,
      originalName: req.file.originalname, filename: req.file.filename, mimeType: req.file.mimetype, size: req.file.size,
    });
    await audit.record(req, 'document.upload', 'document', doc.id, { via: 'consult' });
    res.status(201).json({ success: true, document: doc });
  } catch (err) { await fs.unlink(req.file.path).catch(() => {}); throw err; }
});

// GET /api/consults/:id/messages - chat history (also available after the call)
exports.messages = asyncHandler(async (req, res) => {
  const { appt } = await consult.loadForUser(req.user, req.params.id);
  const messages = await ConsultMessage.find({ appointment: appt._id }).sort({ at: 1 }).limit(500);
  await audit.record(req, 'consult.messages.view', 'appointment', appt.id);
  res.json({ success: true, messages });
});
