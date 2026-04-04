function validateRegister(req, _res, next) {
  const errors = [];
  const name = String(req.body?.name || req.body?.fullName || '').trim();
  const email = String(req.body?.email || '').trim();
  const password = String(req.body?.password || '');

  if (!name) {
    errors.push('name is required.');
  }

  if (!email) {
    errors.push('email is required.');
  } else if (!/^\S+@\S+\.\S+$/.test(email)) {
    errors.push('email must be valid.');
  }

  if (!password) {
    errors.push('password is required.');
  } else if (password.length < 6) {
    errors.push('password must be at least 6 characters.');
  }

  if (errors.length > 0) {
    const error = new Error('Auth validation failed.');
    error.statusCode = 400;
    error.details = errors;
    return next(error);
  }

  return next();
}

function validateLogin(req, _res, next) {
  const errors = [];
  const email = String(req.body?.email || '').trim();
  const password = String(req.body?.password || '');

  if (!email) {
    errors.push('email is required.');
  } else if (!/^\S+@\S+\.\S+$/.test(email)) {
    errors.push('email must be valid.');
  }

  if (!password) {
    errors.push('password is required.');
  }

  if (errors.length > 0) {
    const error = new Error('Auth validation failed.');
    error.statusCode = 400;
    error.details = errors;
    return next(error);
  }

  return next();
}

function validateGoogleAuth(req, _res, next) {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const googleId = String(req.body?.googleId || '').trim();

  const errors = [];

  if (!email) {
    errors.push('email is required.');
  } else if (!/^\S+@\S+\.\S+$/.test(email)) {
    errors.push('email must be valid.');
  }

  if (!googleId) {
    errors.push('googleId is required.');
  }

  if (errors.length > 0) {
    const error = new Error('Auth validation failed.');
    error.statusCode = 400;
    error.details = errors;
    return next(error);
  }

  return next();
}

export const authValidation = {
  register: [validateRegister],
  login: [validateLogin],
  google: [validateGoogleAuth]
};
