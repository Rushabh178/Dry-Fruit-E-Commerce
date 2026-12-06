function createValidationError(details) {
  const error = new Error('Coupon validation failed.');
  error.statusCode = 400;
  error.details = details;
  return error;
}

function validatePayload(payload, { mode }) {
  const errors = [];

  if (mode === 'validate') {
    if (!payload.code || !String(payload.code).trim()) {
      errors.push('code is required.');
    }

    if (payload.orderValue === undefined && payload.subtotal === undefined) {
      errors.push('orderValue is required.');
    }

    const orderValue = Number(payload.orderValue ?? payload.subtotal);
    if (!Number.isFinite(orderValue) || orderValue < 0) {
      errors.push('orderValue must be a number greater than or equal to 0.');
    }
  }

  if (mode === 'create') {
    const requiredFields = [
      'code',
      'discountType',
      'value',
      'minOrderValue',
      'expiryDate'
    ];

    for (const field of requiredFields) {
      if (payload[field] === undefined || payload[field] === null || payload[field] === '') {
        errors.push(`${field} is required.`);
      }
    }

    if (payload.discountType !== undefined && !['fixed', 'percentage'].includes(payload.discountType)) {
      errors.push('discountType must be one of: fixed, percentage.');
    }

    if (payload.value !== undefined && (!Number.isFinite(Number(payload.value)) || Number(payload.value) <= 0)) {
      errors.push('value must be a number greater than 0.');
    }

    if (
      payload.minOrderValue !== undefined &&
      (!Number.isFinite(Number(payload.minOrderValue)) || Number(payload.minOrderValue) < 0)
    ) {
      errors.push('minOrderValue must be a number greater than or equal to 0.');
    }

    const hasTotal = payload.usageLimit !== undefined && payload.usageLimit !== null && payload.usageLimit !== '';
    if (hasTotal && (!Number.isInteger(Number(payload.usageLimit)) || Number(payload.usageLimit) < 1)) {
      errors.push('usageLimit must be an integer greater than 0.');
    }
    if (
      payload.perUserLimit !== undefined &&
      (!Number.isInteger(Number(payload.perUserLimit)) || Number(payload.perUserLimit) < 1)
    ) {
      errors.push('perUserLimit must be an integer greater than 0.');
    }

    if (payload.expiryDate !== undefined && Number.isNaN(new Date(payload.expiryDate).getTime())) {
      errors.push('expiryDate must be a valid date.');
    }
  }

  if (mode === 'update') {
    const updatableFields = ['code', 'discountType', 'value', 'minOrderValue', 'expiryDate', 'usageLimit', 'perUserLimit', 'usageMode'];
    const providedFields = updatableFields.filter((field) => payload[field] !== undefined);

    if (providedFields.length === 0) {
      errors.push('At least one updatable field is required.');
    }

    if (payload.code !== undefined && !String(payload.code || '').trim()) {
      errors.push('code cannot be empty.');
    }

    if (payload.discountType !== undefined && !['fixed', 'percentage'].includes(payload.discountType)) {
      errors.push('discountType must be one of: fixed, percentage.');
    }

    if (payload.value !== undefined && (!Number.isFinite(Number(payload.value)) || Number(payload.value) <= 0)) {
      errors.push('value must be a number greater than 0.');
    }

    if (
      payload.minOrderValue !== undefined &&
      (!Number.isFinite(Number(payload.minOrderValue)) || Number(payload.minOrderValue) < 0)
    ) {
      errors.push('minOrderValue must be a number greater than or equal to 0.');
    }

    const hasTotal = payload.usageLimit !== undefined && payload.usageLimit !== null && payload.usageLimit !== '';
    if (hasTotal && (!Number.isInteger(Number(payload.usageLimit)) || Number(payload.usageLimit) < 1)) {
      errors.push('usageLimit must be an integer greater than 0.');
    }
    if (
      payload.perUserLimit !== undefined &&
      (!Number.isInteger(Number(payload.perUserLimit)) || Number(payload.perUserLimit) < 1)
    ) {
      errors.push('perUserLimit must be an integer greater than 0.');
    }

    if (payload.expiryDate !== undefined && Number.isNaN(new Date(payload.expiryDate).getTime())) {
      errors.push('expiryDate must be a valid date.');
    }
  }

  return errors;
}

function validator(mode) {
  return (req, _res, next) => {
    const errors = validatePayload(req.body || {}, { mode });
    if (errors.length > 0) {
      return next(createValidationError(errors));
    }

    return next();
  };
}

export const couponsValidation = {
  validate: [validator('validate')],
  create: [validator('create')],
  update: [validator('update')]
};
