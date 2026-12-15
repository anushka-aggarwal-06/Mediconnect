const router = require('express').Router();
const c = require('../controllers/consultController');
const { protect, authorize } = require('../middleware/auth');
const { uploadDocument } = require('../middleware/upload');
router.use(protect, authorize('patient', 'doctor'));
router.post('/:id/token', c.token);
router.post('/:id/files', uploadDocument.single('file'), c.uploadFile);
router.get('/:id/messages', c.messages);
module.exports = router;
