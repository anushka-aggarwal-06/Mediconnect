const router = require('express').Router();
const c = require('../controllers/doctorController');
const { protect, authorize } = require('../middleware/auth');

// Public
router.get('/', c.list);
router.get('/specializations', c.specializations);
router.get('/filters', c.filters);
// Admin: all doctors (inactive too). "/admin/all" must come before "/:id"
router.get('/admin/all', protect, authorize('admin'), c.listAll);
// Doctor's own ("/me/..." routes MUST be before "/:id")
router.get('/me/profile', protect, authorize('doctor'), c.myProfile);
router.put('/me/profile', protect, authorize('doctor'), c.updateMyProfile);
router.put('/me/availability', protect, authorize('doctor'), c.updateMyAvailability);
router.put('/me/schedule', protect, authorize('doctor'), c.updateMySchedule);
router.get('/me/earnings', protect, authorize('doctor'), c.earnings);
router.get('/:id', c.getOne);
router.get('/:id/slots', c.slots);
router.get('/:id/reviews', c.reviews);
// Admin CRUD
router.post('/', protect, authorize('admin'), c.create);
router.put('/:id', protect, authorize('admin'), c.update);
router.delete('/:id', protect, authorize('admin'), c.remove);
module.exports = router;
