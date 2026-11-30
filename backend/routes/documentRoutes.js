const router = require('express').Router();
const c = require('../controllers/documentController');
const { protect, authorize } = require('../middleware/auth');
const { uploadDocument } = require('../middleware/upload');

router.use(protect);
router.post('/', authorize('patient'), uploadDocument.single('file'), c.upload);
router.get('/my', authorize('patient'), c.mine);
router.get('/:id/download', c.download);
router.delete('/:id', authorize('patient', 'admin'), c.remove);
module.exports = router;
