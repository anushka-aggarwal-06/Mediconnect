const router = require('express').Router();
const c = require('../controllers/appointmentController');
const { protect, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const rateLimit = require('../middleware/rateLimit');
const { checkBooking, checkReschedule, checkReview } = require('../utils/validators');

router.use(protect);
router.post('/', authorize('patient'), validate(checkBooking), c.book);                       // pay-at-clinic booking
router.post('/hold', authorize('patient'), rateLimit({ name: 'hold', max: 30, keyFn: (r) => r.user.id }), validate(checkBooking), c.hold); // step 1 of paid booking
router.get('/my', authorize('patient'), c.mine);
router.get('/doctor', authorize('doctor'), c.doctorList);
router.get('/', authorize('admin'), c.adminList);
router.get('/:id', c.getOne);                                   // permission checked inside the controller
router.get('/:id/documents', c.documents);
router.get('/:id/cancel-preview', c.cancelPreview);
router.post('/:id/confirm', authorize('patient'), c.confirm);                                 // payment-verified, transaction-safe
router.patch('/:id/reschedule', authorize('patient'), validate(checkReschedule), c.reschedule);
router.patch('/:id/cancel', authorize('patient', 'admin'), c.cancel);
router.patch('/:id/status', authorize('doctor'), c.setStatus);
router.post('/:id/prescription', authorize('doctor'), c.prescribe);
router.post('/:id/review', authorize('patient'), validate(checkReview), c.review);
module.exports = router;
