const express = require('express');
const { authenticate } = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const auction = require('../controllers/auctionController');
const bid = require('../controllers/bidController');

const router = express.Router();

router.get('/bids/my-bids', authenticate, requireRole('BUYER'), bid.myBids);
router.get('/', auction.listAuctions);
router.get('/:id', auction.auctionDetails);
router.post('/', authenticate, requireRole('SELLER'), require('../controllers/auctionCreateController').createAuction);
router.post('/:id/bids', authenticate, requireRole('BUYER'), bid.placeAuctionBid);
router.get('/:id/bids', bid.listAuctionBids);
router.put('/:id', authenticate, auction.updateAuction);
router.post('/:id/close', authenticate, auction.closeAuction);

module.exports = router;
