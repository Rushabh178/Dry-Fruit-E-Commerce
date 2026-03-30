function createValidationError(details) {
  const error = new Error('User validation failed.');
  error.statusCode = 400;
  error.details = details;
  return error;
}

function validateUpdateProfile(req, _res, next) {
  const errors = [];
  const name = req.body?.name ?? req.body?.fullName;
  const email = req.body?.email;

  if (name !== undefined) {
    const normalizedName = String(name || '').trim();
    if (!normalizedName || normalizedName.length < 2) {
      errors.push('name must be at least 2 characters.');
    }
  }

  if (email !== undefined) {
    const normalizedEmail = String(email || '').trim();
    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      errors.push('email must be valid.');
    }
  }

  if (name === undefined && email === undefined) {
    errors.push('At least one of name or email must be provided.');
  }

  if (errors.length > 0) {
    return next(createValidationError(errors));
  }

  return next();
}

export const usersValidation = {
  updateProfile: [validateUpdateProfile]
};
