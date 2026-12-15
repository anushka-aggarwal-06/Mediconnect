const router = require('express').Router();
const c = require('../controllers/recordController');
const { protect, authorize } = require('../middleware/auth');
router.use(protect);
router.get('/me', authorize('patient'), c.me);
router.put('/me', authorize('patient'), c.updateMe);
router.get('/patient/:patientId', authorize('doctor'), c.patientSummary);
module.exports = router;
