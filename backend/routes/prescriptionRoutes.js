const router = require('express').Router();
const c = require('../controllers/prescriptionController');
const { protect } = require('../middleware/auth');
const rateLimit = require('../middleware/rateLimit');
router.get('/verify/:code', rateLimit({ name: 'verify', max: 30 }), c.verify);   // public
router.get('/:appointmentId/pdf', protect, c.pdf);
module.exports = router;
