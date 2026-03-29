function badRequest(res, message) {
  return res.status(400).json({ success: false, message });
}

function validateCreateIntent(req, res, next) {
  const { amount, currency } = req.body;

  if (amount === undefined || amount === null || amount === '') {
    return badRequest(res, 'amount is required.');
  }
  const parsed = Number(amount);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return badRequest(res, 'amount must be a positive number.');
  }
  if (currency && typeof currency !== 'string') {
    return badRequest(res, 'currency must be a string.');
  }

  next();
}

function validateVerify(req, res, next) {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

  if (!razorpay_order_id || typeof razorpay_order_id !== 'string') {
    return badRequest(res, 'razorpay_order_id is required.');
  }
  if (!razorpay_payment_id || typeof razorpay_payment_id !== 'string') {
    return badRequest(res, 'razorpay_payment_id is required.');
  }
  if (!razorpay_signature || typeof razorpay_signature !== 'string') {
    return badRequest(res, 'razorpay_signature is required.');
  }

  next();
}

export const paymentsValidation = {
  createIntent: [validateCreateIntent],
  verify: [validateVerify]
};
