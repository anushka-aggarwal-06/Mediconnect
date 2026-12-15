const asyncHandler = require('../utils/asyncHandler');
const reports = require('../services/reportService');
const cache = require('../config/cache');

// Admin reports are aggregation pipelines (heavier queries) -> cached for 60 s with the cache-aside helper.
exports.summary = asyncHandler(async (req, res) => res.json({ success: true, ...(await cache.wrap('reports:summary', 60, () => reports.summary())) }));
exports.byDoctor = asyncHandler(async (req, res) => res.json({ success: true, rows: await cache.wrap('reports:by-doctor', 60, () => reports.byDoctor()) }));
exports.monthly = asyncHandler(async (req, res) => res.json({ success: true, rows: await cache.wrap('reports:monthly', 60, () => reports.monthly()) }));
