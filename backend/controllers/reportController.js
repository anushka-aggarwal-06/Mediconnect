const asyncHandler = require('../utils/asyncHandler');
const reports = require('../services/reportService');
exports.summary = asyncHandler(async (req, res) => res.json({ success: true, ...(await reports.summary()) }));
exports.byDoctor = asyncHandler(async (req, res) => res.json({ success: true, rows: await reports.byDoctor() }));
exports.monthly = asyncHandler(async (req, res) => res.json({ success: true, rows: await reports.monthly() }));
