import mongoose from 'mongoose';
import Coupon from './coupons.model.js';

function normalizeAmount(amount) {
  const parsed = Number(amount);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return 0;
  }
  return parsed;
}

function assertValidObjectId(value) {
  return Boolean(value) && mongoose.Types.ObjectId.isValid(String(value));
}

function buildCouponError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function escapeRegex(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildExactCodeMatcher(code) {
  return new RegExp(`^${escapeRegex(String(code || '').trim())}$`, 'i');
}

const couponsService = {
  async listAdminCoupons() {
    const coupons = await Coupon.find({}).sort({ createdAt: -1 }).lean();
    const now = Date.now();

    return coupons.map((coupon) => {
      const usedCount = coupon.usedBy.length;
      const remainingUses = Math.max(0, coupon.usageLimit - usedCount);

      return {
        ...coupon,
        usedCount,
        remainingUses,
        isExpired: new Date(coupon.expiryDate).getTime() <= now,
        isDepleted: usedCount >= coupon.usageLimit
      };
    });
  },

  async listVisibleCoupons(user) {
    const userId = user?.userId;
    const now = new Date();
    const coupons = await Coupon.find({ expiryDate: { $gt: now } }).sort({ createdAt: -1 }).lean();

    return coupons
      .filter((coupon) => coupon.usedBy.length < coupon.usageLimit)
      .map((coupon) => ({
        _id: coupon._id,
        code: coupon.code,
        discountType: coupon.discountType,
        value: coupon.value,
        minOrderValue: coupon.minOrderValue,
        expiryDate: coupon.expiryDate,
        usageLimit: coupon.usageLimit,
        remainingUses: Math.max(0, coupon.usageLimit - coupon.usedBy.length),
        alreadyUsed: assertValidObjectId(userId)
          ? coupon.usedBy.some((usedUserId) => String(usedUserId) === String(userId))
          : false
      }));
  },

  async createCoupon(payload) {
    const code = String(payload.code || '').trim().toUpperCase();
    const discountType = payload.discountType;
    const value = normalizeAmount(payload.value);
    const minOrderValue = normalizeAmount(payload.minOrderValue);
    const usageLimit = Number(payload.usageLimit);
    const expiryDate = new Date(payload.expiryDate);

    if (!code) {
      throw buildCouponError('Coupon code is required.');
    }

    if (!['fixed', 'percentage'].includes(discountType)) {
      throw buildCouponError('discountType must be one of: fixed, percentage.');
    }

    if (!Number.isFinite(value) || value <= 0) {
      throw buildCouponError('value must be a positive number.');
    }

    if (discountType === 'percentage' && value > 100) {
      throw buildCouponError('Percentage coupon value cannot exceed 100.');
    }

    if (!Number.isFinite(minOrderValue) || minOrderValue < 0) {
      throw buildCouponError('minOrderValue must be greater than or equal to 0.');
    }

    if (!Number.isInteger(usageLimit) || usageLimit < 1) {
      throw buildCouponError('usageLimit must be an integer greater than 0.');
    }

    if (Number.isNaN(expiryDate.getTime())) {
      throw buildCouponError('expiryDate must be a valid date.');
    }

    if (expiryDate.getTime() <= Date.now()) {
      throw buildCouponError('expiryDate must be in the future.');
    }

    const existingCoupon = await Coupon.findOne({ code: buildExactCodeMatcher(code) }).lean();
    if (existingCoupon) {
      throw buildCouponError('Coupon code already exists.', 409);
    }

    const createdCoupon = await Coupon.create({
      code,
      discountType,
      value,
      minOrderValue,
      expiryDate,
      usageLimit,
      usedBy: []
    });

    return createdCoupon.toObject();
  },

  async updateCoupon(couponId, payload) {
    if (!assertValidObjectId(couponId)) {
      throw buildCouponError('Invalid coupon id.');
    }

    const coupon = await Coupon.findById(couponId);
    if (!coupon) {
      throw buildCouponError('Coupon not found.', 404);
    }

    const nextCode = payload.code !== undefined ? String(payload.code || '').trim().toUpperCase() : coupon.code;
    const nextDiscountType = payload.discountType !== undefined ? payload.discountType : coupon.discountType;
    const nextValue = payload.value !== undefined ? normalizeAmount(payload.value) : coupon.value;
    const nextMinOrderValue = payload.minOrderValue !== undefined ? normalizeAmount(payload.minOrderValue) : coupon.minOrderValue;
    const nextUsageLimit = payload.usageLimit !== undefined ? Number(payload.usageLimit) : coupon.usageLimit;
    const nextExpiryDate = payload.expiryDate !== undefined ? new Date(payload.expiryDate) : coupon.expiryDate;

    if (!nextCode) {
      throw buildCouponError('Coupon code is required.');
    }

    if (!['fixed', 'percentage'].includes(nextDiscountType)) {
      throw buildCouponError('discountType must be one of: fixed, percentage.');
    }

    if (!Number.isFinite(nextValue) || nextValue <= 0) {
      throw buildCouponError('value must be a positive number.');
    }

    if (nextDiscountType === 'percentage' && nextValue > 100) {
      throw buildCouponError('Percentage coupon value cannot exceed 100.');
    }

    if (!Number.isFinite(nextMinOrderValue) || nextMinOrderValue < 0) {
      throw buildCouponError('minOrderValue must be greater than or equal to 0.');
    }

    if (!Number.isInteger(nextUsageLimit) || nextUsageLimit < 1) {
      throw buildCouponError('usageLimit must be an integer greater than 0.');
    }

    if (nextUsageLimit < coupon.usedBy.length) {
      throw buildCouponError('usageLimit cannot be less than current used count.');
    }

    if (Number.isNaN(nextExpiryDate.getTime())) {
      throw buildCouponError('expiryDate must be a valid date.');
    }

    const duplicate = await Coupon.findOne({
      code: buildExactCodeMatcher(nextCode),
      _id: { $ne: coupon._id }
    }).lean();
    if (duplicate) {
      throw buildCouponError('Coupon code already exists.', 409);
    }

    coupon.code = nextCode;
    coupon.discountType = nextDiscountType;
    coupon.value = nextValue;
    coupon.minOrderValue = nextMinOrderValue;
    coupon.usageLimit = nextUsageLimit;
    coupon.expiryDate = nextExpiryDate;

    await coupon.save();

    return coupon.toObject();
  },

  async deleteCoupon(couponId) {
    if (!assertValidObjectId(couponId)) {
      throw buildCouponError('Invalid coupon id.');
    }

    const deletedCoupon = await Coupon.findByIdAndDelete(couponId).lean();
    if (!deletedCoupon) {
      throw buildCouponError('Coupon not found.', 404);
    }

    return {
      _id: deletedCoupon._id,
      code: deletedCoupon.code
    };
  },

  async validateCoupon(payload, user) {
    const code = String(payload.code || '').trim().toUpperCase();
    const orderValue = normalizeAmount(payload.orderValue ?? payload.subtotal);

    if (!code) {
      throw buildCouponError('Coupon code is required.');
    }

    const coupon = await Coupon.findOne({ code: buildExactCodeMatcher(code) });
    if (!coupon) {
      throw buildCouponError('Invalid coupon code.', 404);
    }

    const isExpired = new Date(coupon.expiryDate).getTime() < Date.now();
    if (isExpired) {
      throw buildCouponError('Coupon has expired.');
    }

    if (orderValue < coupon.minOrderValue) {
      throw buildCouponError(`Minimum order value for this coupon is ${coupon.minOrderValue}.`);
    }

    if (coupon.usedBy.length >= coupon.usageLimit) {
      throw buildCouponError('Coupon usage limit has been reached.');
    }

    const userId = user?.userId;
    if (assertValidObjectId(userId)) {
      const hasUserUsedCoupon = coupon.usedBy.some((usedUserId) => String(usedUserId) === String(userId));
      if (hasUserUsedCoupon) {
        throw buildCouponError('You have already used this coupon.');
      }
    }

    const discount =
      coupon.discountType === 'percentage' ? (orderValue * coupon.value) / 100 : coupon.value;
    const finalDiscount = Math.min(discount, orderValue);

    return {
      code: coupon.code,
      discountType: coupon.discountType,
      discount: Number(finalDiscount.toFixed(2)),
      originalTotal: Number(orderValue.toFixed(2)),
      finalTotal: Number((orderValue - finalDiscount).toFixed(2)),
      minOrderValue: coupon.minOrderValue,
      expiryDate: coupon.expiryDate,
      usageLimit: coupon.usageLimit,
      usedCount: coupon.usedBy.length
    };
  },

  async markCouponUsed({ code, userId }) {
    if (!assertValidObjectId(userId)) {
      return { updated: false };
    }

    const couponDoc = await Coupon.findOneAndUpdate(
      {
        code: buildExactCodeMatcher(String(code || '').trim()),
        expiryDate: { $gt: new Date() },
        $expr: { $lt: [{ $size: '$usedBy' }, '$usageLimit'] },
        usedBy: { $ne: userId }
      },
      { $addToSet: { usedBy: userId } },
      { new: true }
    ).lean();

    return {
      updated: Boolean(couponDoc),
      coupon: couponDoc || null
    };
  }
};

export default couponsService;
