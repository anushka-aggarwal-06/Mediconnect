const asyncHandler = require('../utils/asyncHandler');
const { BadRequestError, NotFoundError, ConflictError } = require('../utils/errors');
const { parsePagination, buildMeta, escapeRegex } = require('../utils/pagination');
const { User, Appointment, MedicalDocument } = require('../models');

// GET /api/users?role=&q=&active=&page=&limit=   (admin)
exports.list = asyncHandler(async (req, res) => {
  const page = parsePagination(req.query);
  const filter = {};
  if (['patient', 'doctor', 'admin'].includes(req.query.role)) filter.role = req.query.role;
  if (req.query.active === 'true' || req.query.active === 'false') filter.isActive = req.query.active === 'true';
  if (req.query.q) { const rx = new RegExp(escapeRegex(req.query.q), 'i'); filter.$or = [{ name: rx }, { email: rx }]; }
  const [users, total] = await Promise.all([User.find(filter).sort({ createdAt: -1 }).skip(page.skip).limit(page.limit), User.countDocuments(filter)]);
  res.json({ success: true, users, pagination: buildMeta(page, total) });
});

// PATCH /api/users/:id  { role?, isActive? }  (admin). Doctor role doctors endpoint se manage hota hai.
exports.update = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new NotFoundError('User not found');
  if (user._id.equals(req.user._id)) throw new BadRequestError('You cannot change your own role or status');
  const { role, isActive } = req.body;
  if (role !== undefined) {
    if (!['patient', 'admin'].includes(role)) throw new BadRequestError('Role can only be set to patient or admin here. Manage doctors from the Doctors page.');
    if (user.role === 'doctor') throw new BadRequestError('Doctor accounts are managed from the Doctors page');
    user.role = role;
  }
  if (isActive !== undefined) user.isActive = Boolean(isActive);
  await user.save();
  res.json({ success: true, user });
});

// DELETE /api/users/:id  (admin; appointments na ho tabhi)
exports.remove = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new NotFoundError('User not found');
  if (user._id.equals(req.user._id)) throw new BadRequestError('You cannot delete yourself');
  if (user.role === 'doctor') throw new BadRequestError('Delete doctors from the Doctors page');
  if (await Appointment.exists({ patient: user._id })) throw new ConflictError('User has appointment history. Deactivate the account instead.');
  for (const d of await MedicalDocument.find({ patient: user._id })) await d.deleteOne();
  await user.deleteOne();
  res.json({ success: true, message: 'User deleted' });
});
