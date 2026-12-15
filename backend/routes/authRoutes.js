const router = require('express').Router();
const c = require('../controllers/authController');
const { protect } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { uploadAvatar } = require('../middleware/upload');
const rateLimit = require('../middleware/rateLimit');
const env = require('../config/env');
const { checkRegister, checkPasswordChange } = require('../utils/validators');

const authLimit = rateLimit({ name: 'auth', max: env.AUTH_RATE_LIMIT_MAX }); // brute-force protection
router.post('/register', authLimit, validate(checkRegister), c.register);
router.post('/login', authLimit, c.login);
router.get('/me', protect, c.me);
router.put('/me', protect, c.updateProfile);
router.patch('/password', protect, validate(checkPasswordChange), c.changePassword);
router.post('/me/avatar', protect, uploadAvatar.single('avatar'), c.uploadAvatar);
module.exports = router;
