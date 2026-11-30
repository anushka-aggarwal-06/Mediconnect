// SANITIZATION:
//  1) < > hata dete hain (XSS se bachav)
//  2) keys jo "$" se shuru hon ya "." rakhein hata dete hain (NoSQL injection se bachav, jaise {"$gt": ""})
// Password ko touch nahi karte.
const clean = (value, key) => {
  if (typeof value === 'string') return key === 'password' || key === 'currentPassword' || key === 'newPassword' ? value : value.replace(/[<>]/g, '').trim();
  if (Array.isArray(value)) return value.map((v) => clean(v));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value)
      .filter(([k]) => !k.startsWith('$') && !k.includes('.'))
      .map(([k, v]) => [k, clean(v, k)]));
  }
  return value;
};
module.exports = (req, res, next) => {
  if (req.body && typeof req.body === 'object') req.body = clean(req.body);
  if (req.query) {
    // req.query read-only getter ho sakta hai, isliye mutate karte hain
    for (const k of Object.keys(req.query)) {
      if (k.startsWith('$') || k.includes('.')) delete req.query[k];
      else if (typeof req.query[k] === 'object') delete req.query[k];
    }
  }
  next();
};
