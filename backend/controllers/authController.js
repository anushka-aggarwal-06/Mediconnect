const fs = require('fs/promises');
const path = require('path');
const asyncHandler = require('../utils/asyncHandler');
const { signToken } = require('../utils/token');
const { UnauthorizedError, ForbiddenError, BadRequestError } = require('../utils/errors');
const { User, Doctor } = require('../models');
const { UPLOAD_DIR } = require('../config/env');
const audit = require('../services/auditService');

const respond = (res, status, user) => res.status(status).json({ success: true, token: signToken(user), user });

// POST /api/auth/register  (sirf PATIENT; role body se kabhi nahi lete)
exports.register = asyncHandler(async (req, res) => {
  const { name, email, password, phone } = req.body;
  const user = await User.create({ name, email, password, phone, role: 'patient' }); // schema validation + pre-save hash
  respond(res, 201, user);
});

// POST /api/auth/login
exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) throw new BadRequestError('Validation failed', ['Email and password are required']);
  const user = await User.findByEmailWithPassword(email);
  if (!user || !(await user.comparePassword(password))) {
    await audit.record(req, 'auth.login.failed', 'user', user ? user.id : '', { email: String(email).toLowerCase().slice(0, 80) });
    throw new UnauthorizedError('Invalid email or password'); // same message in both cases (no user enumeration)
  }
  if (!user.isActive) throw new ForbiddenError('This account has been deactivated');
  await audit.record({ ...req, user, ip: req.ip, headers: req.headers }, 'auth.login', 'user', user.id);
  respond(res, 200, user);
});

// GET /api/auth/me
exports.me = asyncHandler(async (req, res) => {
  const doctorProfile = req.user.role === 'doctor' ? await Doctor.findOne({ user: req.user._id }) : null;
  res.json({ success: true, user: req.user, doctorProfile });
});

// PUT /api/auth/me  (profile update)
exports.updateProfile = asyncHandler(async (req, res) => {
  const { name, phone } = req.body;
  if (name !== undefined) req.user.name = name;
  if (phone !== undefined) req.user.phone = phone;
  await req.user.save(); // validators dobara chalte hain
  res.json({ success: true, user: req.user });
});

// PATCH /api/auth/password
exports.changePassword = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.comparePassword(req.body.currentPassword))) throw new BadRequestError('Validation failed', ['Current password is incorrect']);
  user.password = req.body.newPassword;
  await user.save();
  res.json({ success: true, message: 'Password updated' });
});

// POST /api/auth/me/avatar
exports.uploadAvatar = asyncHandler(async (req, res) => {
  if (!req.file) throw new BadRequestError('Please choose an image (field name: avatar)');
  if (req.user.avatar) await fs.unlink(path.join(UPLOAD_DIR, 'avatars', path.basename(req.user.avatar))).catch(() => {});
  req.user.avatar = `/uploads/avatars/${req.file.filename}`;
  await req.user.save();
  res.json({ success: true, user: req.user });
});
