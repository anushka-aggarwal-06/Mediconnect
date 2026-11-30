const router = require('express').Router();
const c = require('../controllers/doctorController');
const { protect, authorize } = require('../middleware/auth');

// Public
router.get('/', c.list);
router.get('/specializations', c.specializations);
// Admin: sab doctors (inactive bhi). "/admin/all" bhi "/:id" se pehle
router.get('/admin/all', protect, authorize('admin'), c.listAll);
// Doctor khud ("/me/..." routes "/:id" se PEHLE rakhna zaroori hai)
router.get('/me/profile', protect, authorize('doctor'), c.myProfile);
router.put('/me/profile', protect, authorize('doctor'), c.updateMyProfile);
router.put('/me/availability', protect, authorize('doctor'), c.updateMyAvailability);
router.get('/:id', c.getOne);
router.get('/:id/slots', c.slots);
// Admin CRUD
router.post('/', protect, authorize('admin'), c.create);
router.put('/:id', protect, authorize('admin'), c.update);
router.delete('/:id', protect, authorize('admin'), c.remove);
module.exports = router;
