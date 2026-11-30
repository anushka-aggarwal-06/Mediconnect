// async controller ka error automatically errorHandler middleware tak pahunchata hai.
module.exports = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
