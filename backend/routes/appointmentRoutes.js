const router = require('express').Router();
const c = require('../controllers/appointmentController');
const { protect, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { checkBooking } = require('../utils/validators');

router.use(protect);
router.post('/', authorize('patient'), validate(checkBooking), c.book);
router.get('/my', authorize('patient'), c.mine);
router.get('/doctor', authorize('doctor'), c.doctorList);
router.get('/', authorize('admin'), c.adminList);
router.get('/:id', c.getOne);                                   // permission controller ke andar
router.get('/:id/documents', c.documents);
router.patch('/:id/cancel', authorize('patient', 'admin'), c.cancel);
router.patch('/:id/status', authorize('doctor'), c.setStatus);
router.post('/:id/prescription', authorize('doctor'), c.prescribe);
module.exports = router;
