// AUDIT TRAIL: every access to sensitive data is written to the AuditLog collection.
// Logging must never break the request, so errors are caught and only written to the application log.
const { AuditLog } = require('../models');
const logger = require('../config/logger');

async function record(req, action, entityType = '', entityId = '', meta) {
  try {
    await AuditLog.create({
      actor: req?.user?._id || null,
      actorRole: req?.user?.role || 'anonymous',
      action, entityType, entityId: entityId ? String(entityId) : '',
      ip: req?.ip || '', userAgent: String(req?.headers?.['user-agent'] || '').slice(0, 200),
      meta,
    });
  } catch (e) { logger.error('audit_write_failed', { action, message: e.message }); }
}

module.exports = { record };
