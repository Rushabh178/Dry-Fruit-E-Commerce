import mongoose from 'mongoose';

const ALLOWED_TYPES = ['home', 'office', 'other'];

function createValidationError(details) {
  const error = new Error('Address validation failed.');
  error.statusCode = 400;
  error.details = details;
  return error;
}

function validateAddressPayload(payload) {
  const errors = [];

  if (!String(payload.fullName || '').trim()) {
    errors.push('fullName is required.');
  }
  if (!/^\d{10}$/.test(String(payload.phone || '').trim())) {
    errors.push('phone must be a valid 10 digit number.');
  }
  if (!/^\d{6}$/.test(String(payload.pincode || '').trim())) {
    errors.push('pincode must be a valid 6 digit number.');
  }
  if (!String(payload.city || '').trim()) {
    errors.push('city is required.');
  }
  if (!String(payload.state || '').trim()) {
    errors.push('state is required.');
  }
  if (!String(payload.street || '').trim()) {
    errors.push('street is required.');
  }

  const type = String(payload.type || 'home').trim().toLowerCase();
  const normalizedType = type === 'work' ? 'office' : type;
  if (!ALLOWED_TYPES.includes(normalizedType)) {
    errors.push(`type must be one of: ${ALLOWED_TYPES.join(', ')}.`);
  }

  return errors;
}

function validateCreate(req, _res, next) {
  const errors = validateAddressPayload(req.body || {});
  if (errors.length > 0) {
    return next(createValidationError(errors));
  }

  return next();
}

function validateUpdate(req, _res, next) {
  if (!mongoose.Types.ObjectId.isValid(String(req.params.id || ''))) {
    return next(createValidationError(['id must be a valid ObjectId.']));
  }

  const errors = validateAddressPayload(req.body || {});
  if (errors.length > 0) {
    return next(createValidationError(errors));
  }

  return next();
}

function validateDelete(req, _res, next) {
  if (!mongoose.Types.ObjectId.isValid(String(req.params.id || ''))) {
    return next(createValidationError(['id must be a valid ObjectId.']));
  }

  return next();
}

export const addressValidation = {
  create: [validateCreate],
  update: [validateUpdate],
  remove: [validateDelete]
};
