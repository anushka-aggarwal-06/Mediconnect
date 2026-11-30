const router = require('express').Router();
const c = require('../controllers/reportController');
const { protect, authorize } = require('../middleware/auth');
router.use(protect, authorize('admin'));
router.get('/summary', c.summary);
router.get('/by-doctor', c.byDoctor);
router.get('/monthly', c.monthly);
module.exports = router;
