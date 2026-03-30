import mongoose from 'mongoose';

function validateObjectId(value, fieldName) {
  if (!value || typeof value !== 'string' || !mongoose.isValidObjectId(value)) {
    return `${fieldName} must be a valid MongoDB ObjectId.`;
  }

  return null;
}

function validateAddPayload(req, _res, next) {
  const productId = req.body?.productId;
  const errors = [];

  const productIdError = validateObjectId(productId, 'productId');
  if (productIdError) {
    errors.push(productIdError);
  }

  if (errors.length > 0) {
    const error = new Error('Wishlist validation failed.');
    error.statusCode = 400;
    error.details = errors;
    return next(error);
  }

  return next();
}

function validateRemoveParams(req, _res, next) {
  const productIdError = validateObjectId(req.params.id, 'id');

  if (productIdError) {
    const error = new Error('Wishlist validation failed.');
    error.statusCode = 400;
    error.details = [productIdError];
    return next(error);
  }

  return next();
}

export const wishlistValidation = {
  add: [validateAddPayload],
  remove: [validateRemoveParams]
};