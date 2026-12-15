const asyncHandler = require('../utils/asyncHandler');
const { NotFoundError, ForbiddenError, BadRequestError } = require('../utils/errors');
const { Appointment, Doctor, User } = require('../models');
const pdf = require('../services/pdfService');
const signing = require('../utils/signing');
const audit = require('../services/auditService');

// GET /api/prescriptions/:appointmentId/pdf  - signed PDF, streamed. Patient owner, the doctor, or admin.
exports.pdf = asyncHandler(async (req, res) => {
  const appt = await Appointment.findById(req.params.appointmentId);
  if (!appt) throw new NotFoundError('Appointment not found');
  const doctor = await Doctor.findById(appt.doctor).populate('user', 'name');
  const u = req.user;
  const ok = u.role === 'admin' || (u.role === 'patient' && appt.patient.equals(u._id)) || (u.role === 'doctor' && doctor.user._id.equals(u._id));
  if (!ok) throw new ForbiddenError('This is not your prescription');
  if (!appt.prescription || !appt.prescription.signature) throw new BadRequestError('No signed prescription exists for this appointment');
  const patient = await User.findById(appt.patient).select('name');
  await audit.record(req, 'prescription.pdf.download', 'appointment', appt.id, { code: appt.prescription.code });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="prescription-${appt.prescription.code}.pdf"`);
  pdf.writePrescription(res, { appointment: appt, doctor: { name: doctor.user.name, specialization: doctor.specialization, qualifications: doctor.qualifications, hospital: doctor.hospital, regNumber: doctor.regNumber }, patient });
});

const mask = (name = '') => name.split(' ').map((w) => (w ? `${w[0]}${'*'.repeat(Math.max(w.length - 1, 1))}` : '')).join(' ');

// GET /api/prescriptions/verify/:code  - PUBLIC. Recomputes the signature from the stored (decrypted) data. Shows no medical details.
exports.verify = asyncHandler(async (req, res) => {
  const code = String(req.params.code || '').toUpperCase();
  const appt = /^MC-[0-9A-F]{12}$/.test(code) ? await Appointment.findOne({ 'prescription.code': code }) : null;
  await audit.record(req, 'prescription.verify', 'prescription', code, { found: !!appt });
  if (!appt) return res.json({ success: true, valid: false, message: 'No prescription found for this code' });
  const rx = appt.prescription;
  const valid = signing.verify({
    appointment: appt.id, doctor: rx.signedBy, regNumber: rx.regNumber, patient: rx.patientName, diagnosis: rx.diagnosis, advice: rx.advice,
    signedAt: rx.signedAt, medicines: rx.medicines.map((m) => ({ name: m.name, dosage: m.dosage, duration: m.duration })),
  }, rx.signature);
  res.json({ success: true, valid, code, doctor: rx.signedBy, regNumber: rx.regNumber, patient: mask(rx.patientName), signedAt: rx.signedAt, message: valid ? 'This prescription is genuine and has not been altered.' : 'WARNING: the stored data does not match the signature. Do not trust this prescription.' });
});
