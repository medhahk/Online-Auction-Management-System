const express = require('express');
const multer = require('multer');
const path = require('path');
const { authenticate } = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const controller = require('../controllers/productController');

const storage = multer.diskStorage({
  destination: path.join(__dirname, '..', 'uploads'),
  filename: (_req, file, cb) => {
    const safeName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${path.extname(file.originalname).toLowerCase()}`;
    cb(null, safeName);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    cb(null, ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype));
  }
});

const router = express.Router();
router.get('/', controller.listProducts);
router.get('/categories', controller.categories);
router.get('/my-products', authenticate, requireRole('SELLER'), controller.myProducts);
router.get('/:id', controller.productDetails);
router.post('/', authenticate, requireRole('SELLER'), upload.single('image'), controller.createProduct);
router.put('/:id', authenticate, requireRole('SELLER'), upload.single('image'), controller.updateProduct);
router.delete('/:id', authenticate, requireRole('SELLER'), controller.deleteProduct);

module.exports = router;
