// MULTER: multipart/form-data (file upload). Avatar = sirf image; Medical document = pdf ya image.
const multer = require('multer');
const path = require('path');
const crypto = require('crypto');
const { BadRequestError } = require('../utils/errors');
const { UPLOAD_DIR, MAX_UPLOAD_MB } = require('../config/env');

const make = (folder, allowed, maxMb) => multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, path.join(UPLOAD_DIR, folder)),
    filename: (req, file, cb) => cb(null, crypto.randomUUID() + path.extname(file.originalname).toLowerCase()), // random naam
  }),
  fileFilter: (req, file, cb) => (allowed.test(file.mimetype) ? cb(null, true) : cb(new BadRequestError('This file type is not allowed'))),
  limits: { fileSize: maxMb * 1024 * 1024 },
});

exports.uploadAvatar = make('avatars', /^image\/(jpeg|png|webp)$/, 2);
exports.uploadDocument = make('documents', /^(application\/pdf|image\/(jpeg|png|webp))$/, MAX_UPLOAD_MB);
