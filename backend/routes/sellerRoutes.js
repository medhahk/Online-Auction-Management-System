const express = require('express');
const rateLimit = require('express-rate-limit');
const { authenticate } = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const { imageUpload } = require('../middleware/imageUpload');
const seller = require('../controllers/sellerController');

const router = express.Router();
const sellerWriteLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false
});

router.use(authenticate, requireRole('SELLER'));

router.get('/dashboard', seller.dashboard);

router.get('/products', seller.listProducts);
router.post('/products', sellerWriteLimiter, ...imageUpload('image'), seller.createProduct);
router.get('/products/eligible', seller.eligibleProducts);
router.get('/products/:id', seller.getProduct);
router.put('/products/:id', sellerWriteLimiter, ...imageUpload('image'), seller.updateProduct);
router.delete('/products/:id', sellerWriteLimiter, seller.deleteProduct);

router.get('/auctions', seller.listAuctions);
router.post('/auctions', sellerWriteLimiter, seller.createAuction);
router.get('/auctions/:id', seller.getAuction);
router.put('/auctions/:id', sellerWriteLimiter, seller.updateAuction);
router.post('/auctions/:id/cancel', sellerWriteLimiter, seller.cancelAuction);
router.get('/auctions/:id/bids', seller.auctionBids);

router.get('/live-bids', seller.listLiveBids);
router.get('/results', seller.results);

router.get('/orders', seller.listOrders);
router.get('/orders/:id', seller.getOrder);
router.put('/orders/:id/status', sellerWriteLimiter, seller.updateOrderStatus);

router.get('/analytics', seller.analytics);
router.get('/store-profile', seller.getStoreProfile);
router.put('/store-profile', sellerWriteLimiter, ...imageUpload('logo'), seller.updateStoreProfile);
router.get('/notifications', seller.listNotifications);
router.put('/notifications/read-all', sellerWriteLimiter, seller.markAllNotificationsRead);
router.put('/notifications/:id/read', seller.markNotificationRead);

module.exports = router;
