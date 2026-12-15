const asyncHandler = require('../utils/asyncHandler');
const { NotFoundError } = require('../utils/errors');
const { parsePagination, buildMeta } = require('../utils/pagination');
const { Notification } = require('../models');

// GET /api/notifications?unread=true&page=
exports.list = asyncHandler(async (req, res) => {
  const page = parsePagination(req.query, 15, 50);
  const filter = { user: req.user._id };
  if (req.query.unread === 'true') filter.read = false;
  const [notifications, total, unread] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(page.skip).limit(page.limit),
    Notification.countDocuments(filter),
    Notification.countDocuments({ user: req.user._id, read: false }),
  ]);
  res.json({ success: true, notifications, unread, pagination: buildMeta(page, total) });
});

exports.markRead = asyncHandler(async (req, res) => {
  const n = await Notification.findOneAndUpdate({ _id: req.params.id, user: req.user._id }, { read: true }, { new: true });
  if (!n) throw new NotFoundError('Notification not found');
  res.json({ success: true, notification: n });
});

exports.readAll = asyncHandler(async (req, res) => {
  const r = await Notification.updateMany({ user: req.user._id, read: false }, { read: true });
  res.json({ success: true, updated: r.modifiedCount });
});
