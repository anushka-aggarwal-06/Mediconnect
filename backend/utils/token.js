const jwt = require('jsonwebtoken');
const { JWT_SECRET, JWT_EXPIRES_IN } = require('../config/env');
// Token ke andar sirf id aur role (password kabhi nahi).
exports.signToken = (user) => jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
exports.verifyToken = (token) => jwt.verify(token, JWT_SECRET);
