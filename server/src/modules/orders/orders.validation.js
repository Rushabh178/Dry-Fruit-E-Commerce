import mongoose from 'mongoose';

const ALLOWED_STATUSES = [
  'Placed',
  'Confirmed',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled'
];

function createValidationError(details) {
  const error = new Error('Order validation failed.');
  error.statusCode = 400;
  error.details = details;
  return error;
}

function validateCreate(req, _res, next) {
  const payload = req.body || {};
  const errors = [];

  if (!Array.isArray(payload.items) || payload.items.length === 0) {
    errors.push('items must be a non-empty array.');
  } else {
    payload.items.forEach((item, index) => {
      if (!mongoose.Types.ObjectId.isValid(String(item?.productId || ''))) {
        errors.push(`items[${index}].productId must be a valid ObjectId.`);
      }
      if (!Number.isFinite(Number(item?.quantity)) || Number(item.quantity) < 1) {
        errors.push(`items[${index}].quantity must be at least 1.`);
      }
      if (!Number.isFinite(Number(item?.unitPrice)) || Number(item.unitPrice) < 0) {
        errors.push(`items[${index}].unitPrice must be greater than or equal to 0.`);
      }
    });
  }

  if (!Number.isFinite(Number(payload.total)) || Number(payload.total) < 0) {
    errors.push('total must be a number greater than or equal to 0.');
  }

  const shippingAddress = payload.shippingAddress;
  if (!shippingAddress || typeof shippingAddress !== 'object' || Array.isArray(shippingAddress)) {
    errors.push('shippingAddress is required.');
  } else {
    ['fullName', 'phone', 'pincode', 'city', 'state', 'street'].forEach((field) => {
      if (!shippingAddress[field] || typeof shippingAddress[field] !== 'string' || !shippingAddress[field].trim()) {
        errors.push(`shippingAddress.${field} is required.`);
      }
    });

    if (
      shippingAddress.type !== undefined &&
      !['home', 'office', 'other', 'work'].includes(String(shippingAddress.type).trim().toLowerCase())
    ) {
      errors.push('shippingAddress.type must be one of: home, office, other.');
    }
  }

  if (errors.length > 0) {
    return next(createValidationError(errors));
  }

  return next();
}

function validateStatusUpdate(req, _res, next) {
  const orderStatus = String(req.body?.orderStatus || '').trim();
  if (!ALLOWED_STATUSES.includes(orderStatus)) {
    return next(createValidationError([`orderStatus must be one of: ${ALLOWED_STATUSES.join(', ')}.`]));
  }

  return next();
}

export const ordersValidation = {
  create: [validateCreate],
  updateStatus: [validateStatusUpdate]
};
