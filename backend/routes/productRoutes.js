const express = require('express');
const { authenticate } = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const controller = require('../controllers/productController');
const { imageUpload } = require('../middleware/imageUpload');

const router = express.Router();
router.get('/', controller.listProducts);
router.get('/categories', controller.categories);
router.get('/my-products', authenticate, requireRole('SELLER'), controller.myProducts);
router.get('/:id', controller.productDetails);
router.post('/', authenticate, requireRole('SELLER'), ...imageUpload('image'), controller.createProduct);
router.put('/:id', authenticate, requireRole('SELLER'), ...imageUpload('image'), controller.updateProduct);
router.delete('/:id', authenticate, requireRole('SELLER'), controller.deleteProduct);

module.exports = router;
