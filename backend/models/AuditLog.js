// AUDIT LOG: who did what, to which record, from where, and when. Append-only (no update/delete endpoints exist).
// A TTL index deletes old entries after AUDIT_RETENTION_DAYS => documented data-retention policy.
const mongoose = require('mongoose');
const { AUDIT_RETENTION_DAYS } = require('../config/env');

const auditSchema = new mongoose.Schema({
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },   // null = anonymous (failed login, public verify)
  actorRole: { type: String, default: 'anonymous' },
  action: { type: String, required: true },                 // e.g. document.download, records.view, auth.login.failed
  entityType: { type: String, default: '' },
  entityId: { type: String, default: '' },
  ip: { type: String, default: '' },
  userAgent: { type: String, default: '' },
  meta: { type: mongoose.Schema.Types.Mixed, default: undefined },
  at: { type: Date, default: Date.now },
}, { versionKey: false, toJSON: { transform: (d, r) => { r.id = String(r._id); delete r._id; return r; } } });

auditSchema.index({ at: -1 });
auditSchema.index({ actor: 1, at: -1 });
auditSchema.index({ entityType: 1, entityId: 1, at: -1 });
auditSchema.index({ at: 1 }, { expireAfterSeconds: AUDIT_RETENTION_DAYS * 86400 });

module.exports = mongoose.model('AuditLog', auditSchema);
