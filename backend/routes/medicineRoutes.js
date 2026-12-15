const router = require('express').Router();
const c = require('../controllers/medicineController');
const { protect, authorize } = require('../middleware/auth');
router.get('/', protect, authorize('doctor', 'admin'), c.search);
module.exports = router;
