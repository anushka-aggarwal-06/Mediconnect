const asyncHandler = require('../utils/asyncHandler');
const { BadRequestError, NotFoundError, ConflictError } = require('../utils/errors');
const { parsePagination, buildMeta, escapeRegex } = require('../utils/pagination');
const { isValidDate } = require('../utils/validators');
const { User, Doctor, Appointment } = require('../models');
const { getSlots, weekday } = require('../services/appointmentService');

const DEFAULT_SLOTS = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '14:00', '14:30', '15:00'];
const defaultAvailability = () => [1, 2, 3, 4, 5, 6].map((day) => ({ day, slots: DEFAULT_SLOTS }));
const SORTS = { rating: { rating: -1 }, fee_asc: { fee: 1 }, fee_desc: { fee: -1 }, experience: { experience: -1 } };
const userFields = 'name email phone avatar';

// GET /api/doctors?q=&specialization=&minFee=&maxFee=&sort=&page=&limit=   (search + filter + sort + pagination)
// includeInactive=true => admin ke liye (deactivated doctors bhi)
const listDoctors = (includeInactive) => asyncHandler(async (req, res) => {
  const { q, specialization, minFee, maxFee, sort = 'rating' } = req.query;
  const page = parsePagination(req.query, 9, 30);
  const filter = includeInactive ? {} : { isActive: true };
  if (specialization) filter.specialization = new RegExp(`^${escapeRegex(specialization)}$`, 'i');
  if (minFee || maxFee) filter.fee = { ...(minFee && { $gte: Number(minFee) }), ...(maxFee && { $lte: Number(maxFee) }) };
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    const userIds = await User.find({ role: 'doctor', name: rx }).distinct('_id'); // naam User collection me hai
    filter.$or = [{ specialization: rx }, { hospital: rx }, { user: { $in: userIds } }];
  }
  const [doctors, total] = await Promise.all([
    Doctor.find(filter).sort({ ...(SORTS[sort] || SORTS.rating), _id: 1 }).skip(page.skip).limit(page.limit).populate('user', userFields), // POPULATE
    Doctor.countDocuments(filter),
  ]);
  res.json({ success: true, doctors, pagination: buildMeta(page, total) });
});
exports.list = listDoctors(false);
exports.listAll = listDoctors(true);

exports.specializations = asyncHandler(async (req, res) => {
  res.json({ success: true, specializations: (await Doctor.specializations()).sort() });
});

// GET /api/doctors/:id
exports.getOne = asyncHandler(async (req, res) => {
  const doctor = await Doctor.findById(req.params.id).populate('user', userFields);
  if (!doctor || !doctor.isActive) throw new NotFoundError('Doctor not found');
  res.json({ success: true, doctor });
});

// GET /api/doctors/:id/slots?date=YYYY-MM-DD
exports.slots = asyncHandler(async (req, res) => {
  const doctor = await Doctor.findById(req.params.id);
  if (!doctor || !doctor.isActive) throw new NotFoundError('Doctor not found');
  const { date } = req.query;
  if (!date || !isValidDate(date)) throw new BadRequestError('Query param "date" is required as YYYY-MM-DD');
  const slots = await getSlots(doctor, date);
  res.json({ success: true, available: slots.length > 0, weekday: weekday(date), slots });
});

// ---------- doctor apna profile ----------
exports.myProfile = asyncHandler(async (req, res) => {
  const doctor = await Doctor.findOne({ user: req.user._id }).populate('user', userFields);
  if (!doctor) throw new NotFoundError('Doctor profile not found');
  res.json({ success: true, doctor });
});

const PROFILE_FIELDS = ['specialization', 'experience', 'fee', 'hospital', 'bio'];
const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));

exports.updateMyProfile = asyncHandler(async (req, res) => {
  const doctor = await Doctor.findOne({ user: req.user._id });
  if (!doctor) throw new NotFoundError('Doctor profile not found');
  doctor.set(pick(req.body, PROFILE_FIELDS)); // whitelist
  await doctor.save();
  res.json({ success: true, doctor });
});

exports.updateMyAvailability = asyncHandler(async (req, res) => {
  if (!Array.isArray(req.body.availability)) throw new BadRequestError('availability must be a list of { day, slots }');
  const doctor = await Doctor.findOne({ user: req.user._id });
  if (!doctor) throw new NotFoundError('Doctor profile not found');
  doctor.availability = req.body.availability;
  await doctor.save(); // pre('validate') hook isse saaf karta hai
  res.json({ success: true, doctor });
});

// ---------- admin CRUD ----------
// POST /api/doctors   (User + Doctor dono banate hain)
exports.create = asyncHandler(async (req, res) => {
  const b = req.body;
  if (!b.password || b.password.length < 6) throw new BadRequestError('Validation failed', ['Password must be at least 6 characters']);
  const user = new User({ name: b.name, email: b.email, password: b.password, phone: b.phone, role: 'doctor' });
  const doctor = new Doctor({ user: user._id, ...pick(b, PROFILE_FIELDS), availability: b.availability || defaultAvailability() });
  await Promise.all([user.validate(), doctor.validate()]); // pehle dono validate, phir save => adha data nahi bachta
  await user.save();
  try { await doctor.save(); } catch (err) { await User.deleteOne({ _id: user._id }); throw err; }
  await doctor.populate('user', userFields);
  res.status(201).json({ success: true, doctor });
});

// PUT /api/doctors/:id
exports.update = asyncHandler(async (req, res) => {
  const doctor = await Doctor.findById(req.params.id);
  if (!doctor) throw new NotFoundError('Doctor not found');
  const b = req.body;
  doctor.set({ ...pick(b, [...PROFILE_FIELDS, 'rating', 'availability', 'isActive']) });
  if (b.name !== undefined) {
    const user = await User.findById(doctor.user);
    user.name = b.name;
    await Promise.all([user.validate(), doctor.validate()]);
    await user.save();
  }
  await doctor.save();
  await doctor.populate('user', userFields);
  res.json({ success: true, doctor });
});

// DELETE /api/doctors/:id  (appointment history ho to delete nahi karte)
exports.remove = asyncHandler(async (req, res) => {
  const doctor = await Doctor.findById(req.params.id);
  if (!doctor) throw new NotFoundError('Doctor not found');
  if (await Appointment.exists({ doctor: doctor._id })) throw new ConflictError('Doctor has appointment history. Deactivate the doctor instead of deleting.');
  await doctor.deleteOne();
  await User.deleteOne({ _id: doctor.user });
  res.json({ success: true, message: 'Doctor deleted' });
});
