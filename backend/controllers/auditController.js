const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, buildMeta, escapeRegex } = require('../utils/pagination');
const { AuditLog } = require('../models');
const audit = require('../services/auditService');
const env = require('../config/env');

// GET /api/audit?action=&actorRole=&entityType=&q=&from=&to=&page=   (admin). Viewing the audit log is itself audited.
exports.list = asyncHandler(async (req, res) => {
  const page = parsePagination(req.query, 20, 100);
  const { action, actorRole, entityType, q, from, to } = req.query;
  const filter = {};
  if (action) filter.action = new RegExp(`^${escapeRegex(action)}`, 'i');
  if (actorRole) filter.actorRole = actorRole;
  if (entityType) filter.entityType = entityType;
  if (q) filter.$or = [{ entityId: new RegExp(escapeRegex(q), 'i') }, { ip: new RegExp(escapeRegex(q), 'i') }];
  if (from || to) filter.at = { ...(from && { $gte: new Date(from) }), ...(to && { $lte: new Date(`${to}T23:59:59.999Z`) }) };
  const [logs, total] = await Promise.all([
    AuditLog.find(filter).sort({ at: -1 }).skip(page.skip).limit(page.limit).populate('actor', 'name email'),
    AuditLog.countDocuments(filter),
  ]);
  await audit.record(req, 'audit.view', 'audit', '', { filter: { action, actorRole, entityType } });
  res.json({ success: true, logs, pagination: buildMeta(page, total), retentionDays: env.AUDIT_RETENTION_DAYS });
});

// GET /api/audit/summary - counts per action in the last 7 days (aggregation)
exports.summary = asyncHandler(async (req, res) => {
  const since = new Date(Date.now() - 7 * 86400000);
  const rows = await AuditLog.aggregate([{ $match: { at: { $gte: since } } }, { $group: { _id: '$action', count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 12 }, { $project: { _id: 0, action: '$_id', count: 1 } }]);
  res.json({ success: true, since, rows });
});
