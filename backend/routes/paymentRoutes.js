const express = require('express');
const { authenticate } = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const controller = require('../controllers/paymentController');

const router = express.Router();

router.post('/', authenticate, requireRole('BUYER'), controller.processPayment);
router.get('/my-payments', authenticate, requireRole('BUYER'), controller.myPayments);
router.get('/history', authenticate, requireRole('BUYER'), controller.myPayments);
router.post('/:id/simulate', authenticate, requireRole('BUYER'), controller.processPaymentById);
router.get('/:id', authenticate, requireRole('BUYER'), controller.paymentDetails);

module.exports = router;
