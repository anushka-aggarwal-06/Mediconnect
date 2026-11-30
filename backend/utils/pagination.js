// PAGINATION: ?page=2&limit=10  ->  skip/limit. Response me total aur pages bhi bhejte hain.
exports.parsePagination = (query, defaultLimit = 10, maxLimit = 50) => {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || defaultLimit, 1), maxLimit);
  return { page, limit, skip: (page - 1) * limit };
};
exports.buildMeta = ({ page, limit }, total) => ({ page, limit, total, pages: Math.max(Math.ceil(total / limit), 1) });
// user ka search text regex me safe tareeke se (special characters escape)
exports.escapeRegex = (s = '') => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
