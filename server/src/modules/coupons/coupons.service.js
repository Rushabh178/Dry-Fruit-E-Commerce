const seedCoupons = [
  {
    code: 'NUTRI10',
    type: 'percentage',
    value: 10,
    minOrderAmount: 40,
    active: true,
    expiresAt: '2099-12-31T00:00:00.000Z'
  },
  {
    code: 'DRYFRUIT100',
    type: 'flat',
    value: 100,
    minOrderAmount: 1200,
    active: true,
    expiresAt: '2099-12-31T00:00:00.000Z'
  }
];

function normalizeAmount(amount) {
  const parsed = Number(amount);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return 0;
  }
  return parsed;
}

const couponsService = {
  async listAvailable() {
    return seedCoupons;
  },

  async validateCoupon(payload) {
    const code = String(payload.code || '').trim().toUpperCase();
    const subtotal = normalizeAmount(payload.subtotal);

    if (!code) {
      const error = new Error('Coupon code is required.');
      error.statusCode = 400;
      throw error;
    }

    const coupon = seedCoupons.find((item) => item.code === code && item.active);
    if (!coupon) {
      const error = new Error('Invalid coupon code.');
      error.statusCode = 404;
      throw error;
    }

    const isExpired = new Date(coupon.expiresAt).getTime() < Date.now();
    if (isExpired) {
      const error = new Error('Coupon has expired.');
      error.statusCode = 400;
      throw error;
    }

    if (subtotal < coupon.minOrderAmount) {
      const error = new Error(`Minimum order amount for this coupon is ${coupon.minOrderAmount}.`);
      error.statusCode = 400;
      throw error;
    }

    const discount = coupon.type === 'percentage' ? (subtotal * coupon.value) / 100 : coupon.value;
    const finalDiscount = Math.min(discount, subtotal);

    return {
      code: coupon.code,
      discount: Number(finalDiscount.toFixed(2)),
      finalTotal: Number((subtotal - finalDiscount).toFixed(2))
    };
  }
};

export default couponsService;
