const express = require('express');
const { authenticate } = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const controller = require('../controllers/adminController');

const router = express.Router();

router.use(authenticate, requireRole('ADMIN'));
router.get('/dashboard', controller.dashboard);
router.get('/users', controller.users);
router.get('/products', controller.pendingProducts);
router.get('/auctions', controller.allAuctions);
router.get('/payments', controller.payments);
router.get('/reports', controller.reports);
router.get('/categories', controller.categories);
router.post('/categories', controller.createCategory);
router.put('/categories/:id', controller.updateCategory);
router.delete('/categories/:id', controller.deleteCategory);
router.put('/users/:id/status', controller.updateUserStatus);
router.put('/products/:id/approval', controller.updateProductApproval);

module.exports = router;
