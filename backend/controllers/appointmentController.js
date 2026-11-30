const asyncHandler = require('../utils/asyncHandler');
const { BadRequestError, NotFoundError, ForbiddenError } = require('../utils/errors');
const { parsePagination, buildMeta } = require('../utils/pagination');
const { Appointment, Doctor, MedicalDocument } = require('../models');
const service = require('../services/appointmentService');

const STATUSES = ['pending', 'confirmed', 'completed', 'cancelled', 'rejected'];
const POPULATE = [
  { path: 'patient', select: 'name email phone avatar' },
  { path: 'doctor', select: 'specialization hospital fee user', populate: { path: 'user', select: 'name avatar' } }, // NESTED POPULATE
];

async function paginatedList(req, res, baseFilter) {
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

// POST /api/appointments  (patient; patient id token se)
exports.book = asyncHandler(async (req, res) => {
  const appt = await service.book(req.user._id, req.body);
  await appt.populate(POPULATE);
  res.status(201).json({ success: true, appointment: appt });
});

exports.mine = asyncHandler((req, res) => paginatedList(req, res, { patient: req.user._id }));
exports.doctorList = asyncHandler(async (req, res) => paginatedList(req, res, { doctor: (await myDoctorProfile(req.user))._id }));
exports.adminList = asyncHandler((req, res) => paginatedList(req, res, {}));

// GET /api/appointments/:id
exports.getOne = asyncHandler(async (req, res) => {
  const appt = await loadWithAccess(req);
  await appt.populate(POPULATE);
  res.json({ success: true, appointment: appt });
});

// PATCH /api/appointments/:id/cancel  (patient owner ya admin)
exports.cancel = asyncHandler(async (req, res) => {
  const appt = await loadWithAccess(req);
  if (req.user.role === 'doctor') throw new ForbiddenError('Doctors should use the status endpoint');
  await service.changeStatus(appt, 'cancelled', req.user.role);
  await appt.populate(POPULATE);
  res.json({ success: true, appointment: appt });
});

// PATCH /api/appointments/:id/status  (doctor owner)  body: { status, notes }
exports.setStatus = asyncHandler(async (req, res) => {
  const appt = await loadWithAccess(req);
  await service.changeStatus(appt, req.body.status, 'doctor', req.body.notes);
  await appt.populate(POPULATE);
  res.json({ success: true, appointment: appt });
});

// POST /api/appointments/:id/prescription  (doctor owner, confirmed ya completed)
exports.prescribe = asyncHandler(async (req, res) => {
  const appt = await loadWithAccess(req);
  if (!['confirmed', 'completed'].includes(appt.status)) throw new BadRequestError('Confirm the appointment before prescribing');
  appt.prescription = { diagnosis: req.body.diagnosis, medicines: req.body.medicines, advice: req.body.advice };
  await appt.save(); // embedded schema validation chalta hai
  res.status(201).json({ success: true, appointment: appt });
});

// GET /api/appointments/:id/documents  (is appointment se jude documents)
exports.documents = asyncHandler(async (req, res) => {
  const appt = await loadWithAccess(req);
  const documents = await MedicalDocument.find({ appointment: appt._id, patient: appt.patient }).sort({ createdAt: -1 });
  res.json({ success: true, documents });
});
