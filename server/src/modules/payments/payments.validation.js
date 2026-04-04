function badRequest(res, message) {
  return res.status(400).json({ success: false, message });
}

function validateCreateIntent(req, res, next) {
  const { amount, currency, items, deliveryFee, couponCode, address } = req.body;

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
  if (!Array.isArray(items) || items.length === 0) {
    return badRequest(res, 'items must be a non-empty array.');
  }
  for (const item of items) {
    if (!item?.productId || typeof item.productId !== 'string') {
      return badRequest(res, 'each item must include productId.');
    }
    if (item.variantId !== undefined && item.variantId !== null && typeof item.variantId !== 'string') {
      return badRequest(res, 'each item variantId must be a string when provided.');
    }
    if (item.variantWeight !== undefined && item.variantWeight !== null && typeof item.variantWeight !== 'string') {
      return badRequest(res, 'each item variantWeight must be a string when provided.');
    }
    const qty = Number(item.quantity);
    if (!Number.isInteger(qty) || qty < 1) {
      return badRequest(res, 'each item quantity must be an integer greater than 0.');
    }
  }
  if (deliveryFee !== undefined) {
    const parsedDelivery = Number(deliveryFee);
    if (!Number.isFinite(parsedDelivery) || parsedDelivery < 0) {
      return badRequest(res, 'deliveryFee must be a non-negative number.');
    }
  }
  if (couponCode !== undefined && couponCode !== null && typeof couponCode !== 'string') {
    return badRequest(res, 'couponCode must be a string.');
  }
  if (!address || typeof address !== 'object' || Array.isArray(address)) {
    return badRequest(res, 'address is required.');
  }

  const requiredAddressFields = ['fullName', 'phone', 'pincode', 'city', 'state', 'street'];
  for (const field of requiredAddressFields) {
    if (!address[field] || typeof address[field] !== 'string' || !address[field].trim()) {
      return badRequest(res, `address.${field} is required.`);
    }
  }
  if (address.landmark !== undefined && typeof address.landmark !== 'string') {
    return badRequest(res, 'address.landmark must be a string.');
  }
  if (address.type !== undefined && !['home', 'office', 'other', 'work'].includes(String(address.type).trim().toLowerCase())) {
    return badRequest(res, 'address.type must be one of home, office, or other.');
  }

  next();
}

function validateVerify(req, res, next) {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature, couponCode } = req.body;

  if (!razorpay_order_id || typeof razorpay_order_id !== 'string') {
    return badRequest(res, 'razorpay_order_id is required.');
  }
  if (!razorpay_payment_id || typeof razorpay_payment_id !== 'string') {
    return badRequest(res, 'razorpay_payment_id is required.');
  }
  if (!razorpay_signature || typeof razorpay_signature !== 'string') {
    return badRequest(res, 'razorpay_signature is required.');
  }
  if (couponCode !== undefined && couponCode !== null && typeof couponCode !== 'string') {
    return badRequest(res, 'couponCode must be a string.');
  }

  next();
}

export const paymentsValidation = {
  createIntent: [validateCreateIntent],
  verify: [validateVerify]
};
