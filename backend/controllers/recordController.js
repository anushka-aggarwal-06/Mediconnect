const asyncHandler = require('../utils/asyncHandler');
const { ForbiddenError, BadRequestError, NotFoundError } = require('../utils/errors');
const { HealthRecord, Appointment, MedicalDocument, Doctor, User } = require('../models');
const audit = require('../services/auditService');
const { checkHealthRecord } = require('../utils/validators');

const emptyRecord = (patient) => ({ patient: String(patient), bloodGroup: '', allergies: [], conditions: [], history: '', emergencyContact: { name: '', phone: '' } });

// GET /api/records/me - the patient's own vault: profile + timeline of visits, prescriptions, documents. NEVER anyone else's.
exports.me = asyncHandler(async (req, res) => {
  const patient = req.user._id;                        // identity comes from the TOKEN, there is no :id to tamper with
  const [record, appts, docs] = await Promise.all([
    HealthRecord.findOne({ patient }),
    Appointment.find({ patient, status: { $in: ['confirmed', 'completed'] } }).sort({ date: -1, slot: -1 }).limit(60).populate({ path: 'doctor', select: 'specialization user', populate: { path: 'user', select: 'name' } }),
    MedicalDocument.find({ patient }).sort({ createdAt: -1 }).limit(60),
  ]);
  const timeline = [
    ...appts.map((a) => ({ type: a.prescription ? 'prescription' : 'visit', at: a.startAt || new Date(`${a.date}T00:00:00Z`), title: `${a.status === 'completed' ? 'Visit' : 'Upcoming visit'} with ${a.doctor?.user?.name || 'doctor'}`, detail: a.prescription ? `Diagnosis: ${a.prescription.diagnosis}` : a.reason, appointmentId: a.id, status: a.status })),
    ...docs.map((d) => ({ type: 'document', at: d.createdAt, title: d.title, detail: `${d.originalName} (${d.sizeLabel})`, documentId: d.id })),
  ].sort((x, y) => new Date(y.at) - new Date(x.at));
  await audit.record(req, 'records.view', 'record', patient);
  res.json({ success: true, record: record ? record.toJSON() : emptyRecord(patient), timeline });
});

// PUT /api/records/me - update allergies / conditions / history
exports.updateMe = asyncHandler(async (req, res) => {
  const errors = checkHealthRecord(req.body);
  if (errors.length) throw new BadRequestError('Validation failed', errors);
  const { bloodGroup, allergies, conditions, history, emergencyContact } = req.body;
  const record = (await HealthRecord.findOne({ patient: req.user._id })) || new HealthRecord({ patient: req.user._id });
  if (bloodGroup !== undefined) record.bloodGroup = bloodGroup;
  if (allergies !== undefined) record.allergies = allergies.filter((a) => a && String(a.name || '').trim()).map((a) => ({ name: String(a.name).trim(), severity: a.severity || 'mild' }));
  if (conditions !== undefined) record.conditions = conditions.filter((c) => c && String(c.name || '').trim()).map((c) => ({ name: String(c.name).trim(), since: c.since || '' }));
  if (history !== undefined) record.history = history;
  if (emergencyContact) record.emergencyContact = { name: emergencyContact.name || '', phone: emergencyContact.phone || '' };
  await record.save();
  await audit.record(req, 'records.update', 'record', req.user._id);
  res.json({ success: true, record: record.toJSON() });
});

// GET /api/records/patient/:patientId - a DOCTOR may see a short safety summary (allergies, conditions, blood group) of a patient
// ONLY if that patient has a live appointment with this doctor. Every access is audited.
exports.patientSummary = asyncHandler(async (req, res) => {
  const profile = await Doctor.findOne({ user: req.user._id });
  if (!profile) throw new NotFoundError('Doctor profile not found');
  const allowed = await Appointment.exists({ doctor: profile._id, patient: req.params.patientId, status: { $in: ['pending', 'confirmed', 'completed'] } });
  await audit.record(req, 'records.doctor.view', 'record', req.params.patientId, { allowed: !!allowed });
  if (!allowed) throw new ForbiddenError('You can only view records of your own patients');
  const [record, patient] = await Promise.all([HealthRecord.findOne({ patient: req.params.patientId }), User.findById(req.params.patientId).select('name')]);
  const r = record ? record.toJSON() : emptyRecord(req.params.patientId);
  res.json({ success: true, summary: { patientName: patient?.name, bloodGroup: r.bloodGroup, allergies: r.allergies, conditions: r.conditions, emergencyContact: r.emergencyContact } });
});
