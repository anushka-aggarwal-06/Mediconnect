const asyncHandler = require('../utils/asyncHandler');
const { escapeRegex } = require('../utils/pagination');
const { Medicine } = require('../models');
const cache = require('../config/cache');

// GET /api/medicines?q=para&limit=10 - autocomplete for the prescription form (cached: the list rarely changes)
exports.search = asyncHandler(async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 40);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 25);
  const medicines = await cache.wrap(`medicines:${q.toLowerCase()}:${limit}`, 300, async () => {
    const rx = new RegExp(escapeRegex(q), 'i');
    const rows = await Medicine.find(q ? { $or: [{ name: rx }, { generic: rx }] } : {}).sort({ name: 1 }).limit(limit);
    return rows.map((m) => m.toJSON());
  });
  res.json({ success: true, medicines });
});
