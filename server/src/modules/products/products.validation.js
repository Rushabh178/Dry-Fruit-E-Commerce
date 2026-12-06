const requiredCreateFields = [
  'name',
  'price',
  'discount',
  'stock',
  'image',
  'category',
  'description',
  'rating',
  'reviewsCount',
  'featured'
];

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function validatePayload(payload, { partial = false, hasImageFile = false } = {}) {
  const errors = [];

  if (!partial) {
    for (const field of requiredCreateFields) {
      if (field === 'image' && hasImageFile) {
        continue;
      }

      if (payload[field] === undefined || payload[field] === null || payload[field] === '') {
        errors.push(`${field} is required.`);
      }
    }
  }

  if (payload.name !== undefined && !isNonEmptyString(payload.name)) {
    errors.push('name must be a non-empty string.');
  }

  if (payload.category !== undefined && !isNonEmptyString(payload.category)) {
    errors.push('category must be a non-empty string.');
  }

  if (payload.description !== undefined && !isNonEmptyString(payload.description)) {
    errors.push('description must be a non-empty string.');
  }

  if (payload.image !== undefined && !isNonEmptyString(payload.image)) {
    errors.push('image must be a non-empty string.');
  }

  if (payload.price !== undefined && (!Number.isFinite(Number(payload.price)) || Number(payload.price) < 0)) {
    errors.push('price must be a number greater than or equal to 0.');
  }

  if (payload.discount !== undefined && (!Number.isFinite(Number(payload.discount)) || Number(payload.discount) < 0 || Number(payload.discount) > 100)) {
    errors.push('discount must be a number between 0 and 100.');
  }

  if (payload.stock !== undefined && (!Number.isFinite(Number(payload.stock)) || Number(payload.stock) < 0)) {
    errors.push('stock must be a number greater than or equal to 0.');
  }

  if (payload.rating !== undefined && (!Number.isFinite(Number(payload.rating)) || Number(payload.rating) < 0 || Number(payload.rating) > 5)) {
    errors.push('rating must be a number between 0 and 5.');
  }

  if (payload.reviewsCount !== undefined && (!Number.isInteger(Number(payload.reviewsCount)) || Number(payload.reviewsCount) < 0)) {
    errors.push('reviewsCount must be an integer greater than or equal to 0.');
  }

  if (payload.featured !== undefined && typeof payload.featured !== 'boolean') {
    const normalizedFeatured = String(payload.featured).trim().toLowerCase();
    if (!['true', 'false'].includes(normalizedFeatured)) {
      errors.push('featured must be a boolean.');
    }
  }

  if (payload.showStock !== undefined && !['true', 'false'].includes(String(payload.showStock).trim().toLowerCase())) {
    errors.push('showStock must be a boolean.');
  }

  if (
    payload.showStockBelow !== undefined &&
    payload.showStockBelow !== '' &&
    (!Number.isInteger(Number(payload.showStockBelow)) || Number(payload.showStockBelow) < 1)
  ) {
    errors.push('showStockBelow must be a whole number of at least 1.');
  }

  if (payload.gstRate !== undefined && payload.gstRate !== '' && payload.gstRate !== null) {
    const rate = Number(payload.gstRate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 40) errors.push('gstRate must be a percentage between 0 and 40.');
  }
  if (payload.hsnCode !== undefined && payload.hsnCode !== '' && !/^\d{4,8}$/.test(String(payload.hsnCode).trim())) {
    errors.push('hsnCode must be 4 to 8 digits.');
  }

  return errors;
}

function createValidator({ partial }) {
  return (req, _res, next) => {
    const payload = req.body || {};
    const hasImageFile = Boolean(req.file);

    if (!partial && !hasImageFile && !isNonEmptyString(payload.image)) {
      const error = new Error('Product validation failed.');
      error.statusCode = 400;
      error.details = ['image is required (upload file or provide image URL).'];
      return next(error);
    }

    if (hasImageFile) {
      delete payload.image;
    }

    const errors = validatePayload(payload, { partial, hasImageFile });
    if (errors.length > 0) {
      const error = new Error('Product validation failed.');
      error.statusCode = 400;
      error.details = errors;
      return next(error);
    }

    return next();
  };
}

export const productsValidation = {
  create: [createValidator({ partial: false })],
  update: [createValidator({ partial: true })]
};

function validateReview(req, _res, next) {
  const errors = [];
  const rating = Number(req.body?.rating);
  const comment = String(req.body?.comment || '').trim();

  if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
    errors.push('rating must be a number between 1 and 5.');
  }

  if (!comment) {
    errors.push('comment is required.');
  }

  if (errors.length > 0) {
    const error = new Error('Review validation failed.');
    error.statusCode = 400;
    error.details = errors;
    return next(error);
  }

  return next();
}

export const productReviewsValidation = {
  upsert: [validateReview]
};
