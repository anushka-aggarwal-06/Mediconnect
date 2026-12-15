const router = require('express').Router();
const c = require('../controllers/paymentController');
const { protect, authorize } = require('../middleware/auth');
router.get('/config', c.config);
router.use(protect, authorize('patient'));
router.post('/order', c.createOrder);
router.post('/mock/pay', c.mockPay);
router.get('/my', c.mine);
module.exports = router;
