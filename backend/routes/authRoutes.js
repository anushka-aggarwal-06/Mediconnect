const router = require('express').Router();
const c = require('../controllers/authController');
const { protect } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { uploadAvatar } = require('../middleware/upload');
const { checkRegister, checkPasswordChange } = require('../utils/validators');

router.post('/register', validate(checkRegister), c.register);
router.post('/login', c.login);
router.get('/me', protect, c.me);
router.put('/me', protect, c.updateProfile);
router.patch('/password', protect, validate(checkPasswordChange), c.changePassword);
router.post('/me/avatar', protect, uploadAvatar.single('avatar'), c.uploadAvatar);
module.exports = router;
