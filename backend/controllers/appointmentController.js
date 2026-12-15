const asyncHandler = require('../utils/asyncHandler');
const { BadRequestError, NotFoundError, ForbiddenError, ConflictError } = require('../utils/errors');
const { parsePagination, buildMeta } = require('../utils/pagination');
const { Appointment, Doctor, MedicalDocument, User, Review } = require('../models');
const service = require('../services/appointmentService');
const slotService = require('../services/slotService');
const audit = require('../services/auditService');
const bus = require('../events/eventBus');
const cache = require('../config/cache');
const signing = require('../utils/signing');
const { checkConfirm } = require('../utils/validators');

const STATUSES = ['held', 'pending', 'confirmed', 'completed', 'cancelled', 'rejected'];
const POPULATE = [
  { path: 'patient', select: 'name email phone avatar' },
  { path: 'doctor', select: 'specialization hospital fee city timezone user', populate: { path: 'user', select: 'name avatar' } }, // NESTED POPULATE
];

async function paginatedList(req, res, baseFilter) {
  await slotService.expireHolds(); // unpaid holds disappear from the lists
  const page = parsePagination(req.query);
  const filter = { ...baseFilter };
  if (STATUSES.includes(req.query.status)) filter.status = req.query.status;
  if (req.query.date) filter.date = req.query.date;
  const [appointments, total] = await Promise.all([
    Appointment.find(filter).sort({ date: -1, slot: -1 }).skip(page.skip).limit(page.limit).populate(POPULATE),
    Appointment.countDocuments(filter),
  ]);
  res.json({ success: true, appointments, pagination: buildMeta(page, total) });
}

const myDoctorProfile = async (user) => {
  const d = await Doctor.findOne({ user: user._id });
  if (!d) throw new NotFoundError('Doctor profile not found');
  return d;
};

// Appointment load + permission check: patient owner / doctor owner / admin
async function loadWithAccess(req) {
  const appt = await Appointment.findById(req.params.id);
  if (!appt) throw new NotFoundError('Appointment not found');
  const u = req.user;
  if (u.role === 'admin') return appt;
  if (u.role === 'patient' && appt.patient.equals(u._id)) return appt;
  if (u.role === 'doctor' && appt.doctor.equals((await myDoctorProfile(u))._id)) return appt;
  throw new ForbiddenError('This is not your appointment');
}
const patientOnly = (req, appt) => { if (!appt.patient.equals(req.user._id)) throw new ForbiddenError('This is not your appointment'); };

// POST /api/appointments  - "pay at clinic" booking (pending until the doctor accepts)
exports.book = asyncHandler(async (req, res) => {
  const appt = await service.book(req.user._id, req.body);
  await appt.populate(POPULATE);
  res.status(201).json({ success: true, appointment: appt });
});

// POST /api/appointments/hold  - step 1 of paid booking: reserve the slot for HOLD_MINUTES
exports.hold = asyncHandler(async (req, res) => {
  const appt = await service.hold(req.user._id, req.body);
  await appt.populate(POPULATE);
  res.status(201).json({ success: true, appointment: appt, holdSeconds: Math.max(Math.round((appt.holdExpiresAt - Date.now()) / 1000), 0) });
});

// POST /api/appointments/:id/confirm  - step 3: gateway signature verified, then booked (transaction-safe)
exports.confirm = asyncHandler(async (req, res) => {
  const appt = await loadWithAccess(req);
  patientOnly(req, appt);
  const errors = checkConfirm(req.body, appt.fee);
  if (errors.length) throw new BadRequestError('Validation failed', errors);
  const confirmed = await service.confirmPaid(appt, req.body);
  await audit.record(req, 'appointment.confirm', 'appointment', appt.id, { paid: appt.fee > 0 });
  await confirmed.populate(POPULATE);
  res.json({ success: true, appointment: confirmed });
});

exports.mine = asyncHandler((req, res) => paginatedList(req, res, { patient: req.user._id }));
exports.doctorList = asyncHandler(async (req, res) => paginatedList(req, res, { doctor: (await myDoctorProfile(req.user))._id, status: { $ne: 'held' } }));
exports.adminList = asyncHandler((req, res) => paginatedList(req, res, {}));

// GET /api/appointments/:id
exports.getOne = asyncHandler(async (req, res) => {
  const appt = await loadWithAccess(req);
  await appt.populate(POPULATE);
  res.json({ success: true, appointment: appt });
});

// GET /api/appointments/:id/cancel-preview  - "you will get Rs. X back"
exports.cancelPreview = asyncHandler(async (req, res) => {
  const appt = await loadWithAccess(req);
  res.json({ success: true, quote: service.cancelPreview(appt, req.user.role === 'patient' ? 'patient' : 'admin'), paid: appt.paymentStatus === 'paid', amount: appt.fee });
});

// PATCH /api/appointments/:id/cancel  (patient owner or admin)
exports.cancel = asyncHandler(async (req, res) => {
  const appt = await loadWithAccess(req);
  if (req.user.role === 'doctor') throw new ForbiddenError('Doctors should use the status endpoint');
  if (!['held', 'pending', 'confirmed'].includes(appt.status)) throw new BadRequestError(`Cannot change status from ${appt.status} to cancelled`);
  const out = await service.cancel(appt, { by: req.user.role, reason: String(req.body?.reason || '').slice(0, 200) });
  await audit.record(req, 'appointment.cancel', 'appointment', appt.id, { refund: out.refund.refundAmount });
  await appt.populate(POPULATE);
  res.json({ success: true, appointment: appt, refund: out.refund });
});

// PATCH /api/appointments/:id/reschedule  body: { date, slot }  (patient owner)
exports.reschedule = asyncHandler(async (req, res) => {
  const appt = await loadWithAccess(req);
  if (req.user.role !== 'patient') throw new ForbiddenError('Only the patient can reschedule');
  await service.reschedule(appt, req.body);
  await audit.record(req, 'appointment.reschedule', 'appointment', appt.id);
  await appt.populate(POPULATE);
  res.json({ success: true, appointment: appt });
});

// PATCH /api/appointments/:id/status  (doctor owner)  body: { status, notes }
exports.setStatus = asyncHandler(async (req, res) => {
  const appt = await loadWithAccess(req);
  await service.changeStatus(appt, req.body.status, 'doctor', req.body.notes);
  await audit.record(req, `appointment.${req.body.status}`, 'appointment', appt.id);
  await appt.populate(POPULATE);
  res.json({ success: true, appointment: appt });
});

// POST /api/appointments/:id/prescription  (doctor owner, confirmed or completed). Signs the prescription (HMAC-SHA256).
exports.prescribe = asyncHandler(async (req, res) => {
  const appt = await loadWithAccess(req);
  if (!['confirmed', 'completed'].includes(appt.status)) throw new BadRequestError('Confirm the appointment before prescribing');
  const [doctor, patient] = await Promise.all([Doctor.findById(appt.doctor).populate('user', 'name'), User.findById(appt.patient).select('name')]);
  const medicines = Array.isArray(req.body.medicines) ? req.body.medicines.map((m) => ({ name: m.name, dosage: m.dosage, duration: m.duration || '' })) : req.body.medicines;
  const signedAt = new Date();
  const snapshot = { signedBy: doctor.user.name, regNumber: doctor.regNumber || '', patientName: patient.name };
  const advice = req.body.advice || '';
  appt.prescription = { diagnosis: req.body.diagnosis, medicines, advice, createdAt: signedAt, signedAt, ...snapshot };
  const signature = signing.sign({ appointment: appt.id, doctor: snapshot.signedBy, regNumber: snapshot.regNumber, patient: snapshot.patientName, diagnosis: req.body.diagnosis, advice, signedAt, medicines: medicines || [] });
  appt.prescription.signature = signature;
  appt.prescription.code = signing.codeFromSignature(signature);
  await appt.save(); // embedded schema validation runs here; diagnosis / medicines are ENCRYPTED before they reach MongoDB
  await audit.record(req, 'prescription.create', 'appointment', appt.id, { code: appt.prescription.code });
  bus.publish('prescription.created', { appointmentId: appt.id });
  res.status(201).json({ success: true, appointment: appt });
});

// POST /api/appointments/:id/review  { stars, comment }  (patient owner, completed, once)
exports.review = asyncHandler(async (req, res) => {
  const appt = await loadWithAccess(req);
  patientOnly(req, appt);
  if (appt.status !== 'completed') throw new BadRequestError('You can rate an appointment after it is completed');
  if (appt.rated) throw new ConflictError('You already rated this appointment');
  const review = await Review.create({ appointment: appt._id, doctor: appt.doctor, patient: req.user._id, stars: Number(req.body.stars), comment: req.body.comment || '' });
  const { avg, count } = await Review.averageFor(appt.doctor);
  await Doctor.updateOne({ _id: appt.doctor }, { $set: { rating: avg, ratingCount: count } });
  appt.rated = true; await appt.save();
  await cache.delByPrefix('doctors:');
  res.status(201).json({ success: true, review, rating: avg, ratingCount: count });
});

// GET /api/appointments/:id/documents
exports.documents = asyncHandler(async (req, res) => {
  const appt = await loadWithAccess(req);
  const documents = await MedicalDocument.find({ appointment: appt._id, patient: appt.patient }).sort({ createdAt: -1 });
  res.json({ success: true, documents });
});
