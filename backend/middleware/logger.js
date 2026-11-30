// CUSTOM MIDDLEWARE: har request ka method, url, status, time print karta hai (body/password nahi).
module.exports = (req, res, next) => {
  const start = Date.now();
  res.on('finish', () => console.log(`${req.method} ${req.originalUrl} -> ${res.statusCode} (${Date.now() - start}ms)`));
  next();
};
