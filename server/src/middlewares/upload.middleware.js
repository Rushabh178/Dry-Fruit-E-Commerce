import multer from 'multer';

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const storage = multer.memoryStorage();

function fileFilter(_req, file, cb) {
  if (!file?.mimetype?.startsWith('image/')) {
    const error = new Error('Only image files are allowed.');
    error.statusCode = 400;
    return cb(error);
  }

  return cb(null, true);
}

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_IMAGE_SIZE
  }
});

export const uploadProductImage = upload.single('image');
export const uploadSiteImage = upload.single('image');
export const uploadDeliveryProof = upload.single('photo');
