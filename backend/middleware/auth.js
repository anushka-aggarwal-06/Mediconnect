const { UnauthorizedError, ForbiddenError } = require('../utils/errors');
const { verifyToken } = require('../utils/token');
const asyncHandler = require('../utils/asyncHandler');
const User = require('../models/User');

// protect: "Authorization: Bearer <token>" verify karta hai aur req.user set karta hai.
exports.protect = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) throw new UnauthorizedError('Please login first');
  let payload;
  try { payload = verifyToken(header.split(' ')[1]); } catch { throw new UnauthorizedError('Invalid or expired token'); }
  const user = await User.findById(payload.id);
  if (!user) throw new UnauthorizedError('User no longer exists');
  if (!user.isActive) throw new ForbiddenError('This account has been deactivated');
  req.user = user; // identity TOKEN se, frontend ke bheje id se nahi
  next();
});

// authorize('admin','doctor') => sirf ye roles allowed (ROLE-BASED ACCESS CONTROL)
exports.authorize = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : next(new ForbiddenError('You are not allowed to do this'));
