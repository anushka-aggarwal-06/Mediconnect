const asyncHandler = require('../utils/asyncHandler');
const { BadRequestError, NotFoundError, ConflictError } = require('../utils/errors');
const { parsePagination, buildMeta, escapeRegex } = require('../utils/pagination');
const { isValidDate, checkSchedule } = require('../utils/validators');
const { rulesToAvailability } = require('../utils/slots');
const { User, Doctor, Appointment, Review } = require('../models');
const { getSlots, weekday } = require('../services/appointmentService');
const slotService = require('../services/slotService');
const cache = require('../config/cache');
const env = require('../config/env');
const { split } = require('../services/paymentMath');

const DEFAULT_SLOTS = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '14:00', '14:30', '15:00'];
const defaultAvailability = () => [1, 2, 3, 4, 5, 6].map((day) => ({ day, slots: DEFAULT_SLOTS }));
const SORTS = { rating: { rating: -1 }, fee_asc: { fee: 1 }, fee_desc: { fee: -1 }, experience: { experience: -1 } };
const userFields = 'name email phone avatar';
const invalidate = () => cache.delByPrefix('doctors:');

// GET /api/doctors?q=&specialization=&city=&language=&minRating=&minFee=&maxFee=&availableOn=&sort=&page=&limit=
// (search + filter + sort + pagination + next-available slot). Cached for 30 s (cache-aside); invalidated on every write/booking.
const listDoctors = (includeInactive) => asyncHandler(async (req, res) => {
  const { q, specialization, city, language, minRating, minFee, maxFee, availableOn, sort = 'rating' } = req.query;
  const page = parsePagination(req.query, 9, 30);
  const key = `doctors:list:${includeInactive ? 'all' : 'pub'}:${JSON.stringify([q, specialization, city, language, minRating, minFee, maxFee, availableOn, sort, page.page, page.limit])}`;

  const body = await cache.wrap(key, 30, async () => {
    const filter = includeInactive ? {} : { isActive: true };
    if (specialization) filter.specialization = new RegExp(`^${escapeRegex(specialization)}$`, 'i');
    if (city) filter.city = new RegExp(escapeRegex(city), 'i');
    if (language) filter.languages = new RegExp(`^${escapeRegex(language)}$`, 'i');
    if (minRating) filter.rating = { $gte: Number(minRating) };
    if (minFee || maxFee) filter.fee = { ...(minFee && { $gte: Number(minFee) }), ...(maxFee && { $lte: Number(maxFee) }) };
    if (q) {
      const rx = new RegExp(escapeRegex(q), 'i');
      const userIds = await User.find({ role: 'doctor', name: rx }).distinct('_id'); // the name lives in the User collection
      filter.$or = [{ specialization: rx }, { hospital: rx }, { city: rx }, { user: { $in: userIds } }];
    }
    if (availableOn) {
      if (!isValidDate(availableOn)) throw new BadRequestError('availableOn must be YYYY-MM-DD');
      const candidates = await Doctor.find(filter);
      filter._id = { $in: [...(await slotService.doctorsFreeOn(candidates, availableOn))] };
    }
    const [doctors, total] = await Promise.all([
      Doctor.find(filter).sort({ ...(SORTS[sort] || SORTS.rating), _id: 1 }).skip(page.skip).limit(page.limit).populate('user', userFields), // POPULATE
      Doctor.countDocuments(filter),
    ]);
    const next = await slotService.nextAvailable(doctors);
    return { doctors: doctors.map((d) => ({ ...d.toJSON(), nextAvailable: next.get(String(d._id)) || null })), pagination: buildMeta(page, total) };
  });
  res.json({ success: true, ...body });
});
exports.list = listDoctors(false);
exports.listAll = listDoctors(true);

exports.specializations = asyncHandler(async (req, res) => {
  const specializations = await cache.wrap('doctors:specializations', 300, async () => (await Doctor.specializations()).sort());
  res.json({ success: true, specializations });
});

// GET /api/doctors/filters - distinct cities + languages for the filter drop-downs
exports.filters = asyncHandler(async (req, res) => {
  const out = await cache.wrap('doctors:filters', 300, async () => ({
    cities: (await Doctor.distinct('city', { isActive: true, city: { $ne: '' } })).sort(),
    languages: (await Doctor.distinct('languages', { isActive: true })).sort(),
  }));
  res.json({ success: true, ...out });
});

// GET /api/doctors/:id
exports.getOne = asyncHandler(async (req, res) => {
  const json = await cache.wrap(`doctors:detail:${req.params.id}`, 60, async () => {
    const doctor = await Doctor.findById(req.params.id).populate('user', userFields);
    return doctor && doctor.isActive ? doctor.toJSON() : null;
  });
  if (!json) throw new NotFoundError('Doctor not found');
  res.json({ success: true, doctor: json });
});

// GET /api/doctors/:id/slots?date=YYYY-MM-DD   (NOT cached: availability must always be exact)
exports.slots = asyncHandler(async (req, res) => {
  const doctor = await Doctor.findById(req.params.id);
  if (!doctor || !doctor.isActive) throw new NotFoundError('Doctor not found');
  const { date } = req.query;
  if (!date || !isValidDate(date)) throw new BadRequestError('Query param "date" is required as YYYY-MM-DD');
  const slots = await getSlots(doctor, date);
  res.json({ success: true, available: slots.length > 0, onLeave: doctor.isOnLeave(date), weekday: weekday(date), timezone: doctor.timezone, slotMins: doctor.slotMins, slots });
});

// GET /api/doctors/:id/reviews
exports.reviews = asyncHandler(async (req, res) => {
  const page = parsePagination(req.query, 5, 20);
  const filter = { doctor: req.params.id };
  const [rows, total] = await Promise.all([Review.find(filter).sort({ createdAt: -1 }).skip(page.skip).limit(page.limit).populate('patient', 'name'), Review.countDocuments(filter)]);
  const reviews = rows.map((r) => ({ id: String(r._id), stars: r.stars, comment: r.comment, createdAt: r.createdAt, patient: (r.patient?.name || 'Patient').split(' ')[0] })); // first name only
  res.json({ success: true, reviews, pagination: buildMeta(page, total) });
});

// ---------- doctor's own profile ----------
exports.myProfile = asyncHandler(async (req, res) => {
  const doctor = await Doctor.findOne({ user: req.user._id }).populate('user', userFields);
  if (!doctor) throw new NotFoundError('Doctor profile not found');
  res.json({ success: true, doctor });
});

const PROFILE_FIELDS = ['specialization', 'experience', 'fee', 'hospital', 'bio', 'qualifications', 'regNumber', 'city', 'languages', 'timezone'];
const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));
const normalise = (o) => (typeof o.languages === 'string' ? { ...o, languages: o.languages.split(',').map((s) => s.trim()).filter(Boolean) } : o);

exports.updateMyProfile = asyncHandler(async (req, res) => {
  const doctor = await Doctor.findOne({ user: req.user._id });
  if (!doctor) throw new NotFoundError('Doctor profile not found');
  doctor.set(normalise(pick(req.body, PROFILE_FIELDS))); // whitelist
  await doctor.save();
  await invalidate();
  res.json({ success: true, doctor });
});

exports.updateMyAvailability = asyncHandler(async (req, res) => {
  if (!Array.isArray(req.body.availability)) throw new BadRequestError('availability must be a list of { day, slots }');
  const doctor = await Doctor.findOne({ user: req.user._id });
  if (!doctor) throw new NotFoundError('Doctor profile not found');
  doctor.availability = req.body.availability;
  await doctor.save(); // pre('validate') hook cleans it
  await invalidate();
  res.json({ success: true, doctor });
});

// PUT /api/doctors/me/schedule - the AVAILABILITY BUILDER: weekly rules + slot length + buffer + leave days + time zone.
// The server generates the bookable slot times from the rules (see utils/slots.js).
exports.updateMySchedule = asyncHandler(async (req, res) => {
  const errors = checkSchedule(req.body);
  if (errors.length) throw new BadRequestError('Validation failed', errors);
  const doctor = await Doctor.findOne({ user: req.user._id });
  if (!doctor) throw new NotFoundError('Doctor profile not found');
  const { rules, slotMins, bufferMins = 0, leaves, timezone } = req.body;
  doctor.rules = rules; doctor.slotMins = slotMins; doctor.bufferMins = bufferMins;
  if (leaves !== undefined) doctor.leaves = leaves.map((l) => ({ date: l.date, reason: l.reason || '' }));
  if (timezone) doctor.timezone = timezone;
  doctor.availability = rulesToAvailability(rules, { slotMins, bufferMins });
  await doctor.save();
  await invalidate();
  res.json({ success: true, doctor, generatedSlots: doctor.availability.reduce((n, a) => n + a.slots.length, 0) });
});

// GET /api/doctors/me/earnings - dashboard numbers (aggregation on completed appointments)
exports.earnings = asyncHandler(async (req, res) => {
  const doctor = await Doctor.findOne({ user: req.user._id });
  if (!doctor) throw new NotFoundError('Doctor profile not found');
  const paid = { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, { $ifNull: ['$fee', 0] }, 0] };
  const [monthly, upcoming] = await Promise.all([
    Appointment.aggregate([
      { $match: { doctor: doctor._id, status: 'completed' } },
      { $group: { _id: { $substrBytes: ['$date', 0, 7] }, consultations: { $sum: 1 }, gross: { $sum: paid } } },
      { $project: { _id: 0, month: '$_id', consultations: 1, gross: 1 } },
      { $sort: { month: 1 } },
    ]),
    Appointment.aggregate([{ $match: { doctor: doctor._id, status: 'confirmed', paymentStatus: 'paid' } }, { $group: { _id: null, gross: { $sum: { $ifNull: ['$fee', 0] } }, count: { $sum: 1 } } }]),
  ]);
  const rows = monthly.map((m) => ({ ...m, ...split(m.gross, env.PLATFORM_FEE_PERCENT) }));
  const thisMonth = new Date().toISOString().slice(0, 7);
  const sum = (k) => rows.reduce((n, r) => n + r[k], 0);
  res.json({
    success: true, platformFeePercent: env.PLATFORM_FEE_PERCENT, monthly: rows.slice(-6),
    totals: { consultations: sum('consultations'), gross: sum('gross'), net: sum('doctorNet'), thisMonthNet: rows.find((r) => r.month === thisMonth)?.doctorNet || 0, upcomingPaid: upcoming[0]?.gross || 0, upcomingCount: upcoming[0]?.count || 0 },
  });
});

// ---------- admin CRUD ----------
// POST /api/doctors   (creates User + Doctor)
exports.create = asyncHandler(async (req, res) => {
  const b = req.body;
  if (!b.password || b.password.length < 6) throw new BadRequestError('Validation failed', ['Password must be at least 6 characters']);
  const user = new User({ name: b.name, email: b.email, password: b.password, phone: b.phone, role: 'doctor' });
  const doctor = new Doctor({ user: user._id, ...normalise(pick(b, PROFILE_FIELDS)), availability: b.availability || defaultAvailability() });
  await Promise.all([user.validate(), doctor.validate()]); // validate both first, then save => no half-created data
  await user.save();
  try { await doctor.save(); } catch (err) { await User.deleteOne({ _id: user._id }); throw err; }
  await doctor.populate('user', userFields);
  await invalidate();
  res.status(201).json({ success: true, doctor });
});

// PUT /api/doctors/:id
exports.update = asyncHandler(async (req, res) => {
  const doctor = await Doctor.findById(req.params.id);
  if (!doctor) throw new NotFoundError('Doctor not found');
  const b = req.body;
  doctor.set(normalise(pick(b, [...PROFILE_FIELDS, 'rating', 'availability', 'isActive'])));
  if (b.name !== undefined) {
    const user = await User.findById(doctor.user);
    user.name = b.name;
    await Promise.all([user.validate(), doctor.validate()]);
    await user.save();
  }
  await doctor.save();
  await doctor.populate('user', userFields);
  await invalidate();
  res.json({ success: true, doctor });
});

// DELETE /api/doctors/:id  (not allowed if appointment history exists)
exports.remove = asyncHandler(async (req, res) => {
  const doctor = await Doctor.findById(req.params.id);
  if (!doctor) throw new NotFoundError('Doctor not found');
  if (await Appointment.exists({ doctor: doctor._id })) throw new ConflictError('Doctor has appointment history. Deactivate the doctor instead of deleting.');
  await doctor.deleteOne();
  await User.deleteOne({ _id: doctor.user });
  await invalidate();
  res.json({ success: true, message: 'Doctor deleted' });
});
