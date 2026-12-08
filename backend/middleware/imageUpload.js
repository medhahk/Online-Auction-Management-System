const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');

const uploadDirectory = path.join(__dirname, '..', 'uploads');
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 }
});

function imageType(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { extension: '.jpg', mimeType: 'image/jpeg' };
  }
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return { extension: '.png', mimeType: 'image/png' };
  }
  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return { extension: '.webp', mimeType: 'image/webp' };
  }
  return null;
}

function imageUpload(fieldName) {
  return [
    upload.single(fieldName),
    async (req, res, next) => {
      if (!req.file) return next();
      const type = imageType(req.file.buffer);
      if (!type) {
        return res.status(400).json({ success: false, message: 'Upload a valid JPEG, PNG, or WebP image.' });
      }

      const filename = `${crypto.randomBytes(16).toString('hex')}${type.extension}`;
      const filePath = path.join(uploadDirectory, filename);
      try {
        await fs.promises.writeFile(filePath, req.file.buffer, { flag: 'wx' });
        req.file.filename = filename;
        req.file.path = filePath;
        req.file.mimetype = type.mimeType;
        return next();
      } catch (error) {
        return next(error);
      }
    }
  ];
}

module.exports = { imageUpload };
