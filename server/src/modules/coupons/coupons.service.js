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

const MODES = ['per_user', 'limited'];

/** Normalised limits (also works for older coupons that only had usageLimit). */
function limitsOf(coupon) {
  const total = coupon.usageLimit === null || coupon.usageLimit === undefined ? null : Number(coupon.usageLimit);
  const perUser = Math.max(1, Number(coupon.perUserLimit) || 1);
  return { total, perUser };
}

function usesBy(coupon, userId) {
  return coupon.usedBy.filter((id) => String(id) === String(userId)).length;
}

/** Parses/validates the usage part of a create/update payload. */
function parseUsage(payload, current = {}) {
  const mode = payload.usageMode !== undefined ? payload.usageMode : current.usageMode || 'limited';
  if (!MODES.includes(mode)) {
    throw buildCouponError('usageMode must be one of: per_user, limited.');
  }

  const rawTotal = payload.usageLimit !== undefined ? payload.usageLimit : current.usageLimit;
  const hasTotal = rawTotal !== null && rawTotal !== undefined && rawTotal !== '';
  const usageLimit = hasTotal ? Number(rawTotal) : null;
  if (hasTotal && (!Number.isInteger(usageLimit) || usageLimit < 1)) {
    throw buildCouponError('usageLimit must be an integer greater than 0.');
  }
  if (mode === 'limited' && usageLimit === null) {
    throw buildCouponError('Limited coupons need a total number of uses (usageLimit).');
  }

  const rawPer = payload.perUserLimit !== undefined ? payload.perUserLimit : current.perUserLimit ?? 1;
  const perUserLimit = Number(rawPer === '' || rawPer === null ? 1 : rawPer);
  if (!Number.isInteger(perUserLimit) || perUserLimit < 1) {
    throw buildCouponError('perUserLimit must be an integer greater than 0.');
  }
  if (usageLimit !== null && perUserLimit > usageLimit) {
    throw buildCouponError('Uses per customer cannot be more than the total uses.');
  }

  return { usageMode: mode, usageLimit, perUserLimit };
}

const couponsService = {
  async listAdminCoupons() {
    const coupons = await Coupon.find({}).sort({ createdAt: -1 }).lean();
    const now = Date.now();

    return coupons.map((coupon) => {
      const { total, perUser } = limitsOf(coupon);
      const usedCount = coupon.usedBy.length;
      const remainingUses = total === null ? null : Math.max(0, total - usedCount);

      return {
        ...coupon,
        usageLimit: total,
        perUserLimit: perUser,
        usageMode: coupon.usageMode || 'limited',
        usedCount,
        uniqueCustomers: new Set(coupon.usedBy.map(String)).size,
        remainingUses,
        isExpired: new Date(coupon.expiryDate).getTime() <= now,
        isDepleted: total !== null && usedCount >= total
      };
    });
  },

  async listVisibleCoupons(user) {
    const userId = user?.userId;
    const now = new Date();
    const coupons = await Coupon.find({ expiryDate: { $gt: now } }).sort({ createdAt: -1 }).lean();

    return coupons
      .filter((coupon) => {
        const { total } = limitsOf(coupon);
        return total === null || coupon.usedBy.length < total;
      })
      .map((coupon) => {
        const { total, perUser } = limitsOf(coupon);
        const myUses = assertValidObjectId(userId) ? usesBy(coupon, userId) : 0;
        return {
          _id: coupon._id,
          code: coupon.code,
          discountType: coupon.discountType,
          value: coupon.value,
          minOrderValue: coupon.minOrderValue,
          expiryDate: coupon.expiryDate,
          usageMode: coupon.usageMode || 'limited',
          usageLimit: total,
          perUserLimit: perUser,
          remainingUses: total === null ? null : Math.max(0, total - coupon.usedBy.length),
          myUses,
          myRemainingUses: Math.max(0, perUser - myUses),
          alreadyUsed: myUses >= perUser
        };
      });
  },

  async createCoupon(payload) {
    const code = String(payload.code || '').trim().toUpperCase();
    const discountType = payload.discountType;
    const value = normalizeAmount(payload.value);
    const minOrderValue = normalizeAmount(payload.minOrderValue);
    const expiryDate = new Date(payload.expiryDate);
    const usage = parseUsage(payload);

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
      ...usage,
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
    const nextUsage = parseUsage(payload, coupon);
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

    if (nextUsage.usageLimit !== null && nextUsage.usageLimit < coupon.usedBy.length) {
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
    coupon.usageLimit = nextUsage.usageLimit;
    coupon.perUserLimit = nextUsage.perUserLimit;
    coupon.usageMode = nextUsage.usageMode;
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

    const { total, perUser } = limitsOf(coupon);
    if (total !== null && coupon.usedBy.length >= total) {
      throw buildCouponError('Sorry, this offer is fully claimed.');
    }

    const userId = user?.userId;
    if (assertValidObjectId(userId) && usesBy(coupon, userId) >= perUser) {
      throw buildCouponError(
        perUser === 1
          ? 'You have already used this coupon.'
          : `You have used this coupon the maximum ${perUser} times.`
      );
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
      usageLimit: total,
      perUserLimit: perUser,
      usedCount: coupon.usedBy.length
    };
  },

  async markCouponUsed({ code, userId }) {
    if (!assertValidObjectId(userId)) {
      return { updated: false };
    }

    const userObjectId = new mongoose.Types.ObjectId(String(userId));
    // Atomic: both limits are checked and the use is recorded in a single DB operation,
    // so two customers can never claim the last slot at the same time.
    const couponDoc = await Coupon.findOneAndUpdate(
      {
        code: buildExactCodeMatcher(String(code || '').trim()),
        expiryDate: { $gt: new Date() },
        $expr: {
          $and: [
            {
              $or: [
                { $eq: [{ $ifNull: ['$usageLimit', null] }, null] },
                { $lt: [{ $size: '$usedBy' }, '$usageLimit'] }
              ]
            },
            {
              $lt: [
                { $size: { $filter: { input: '$usedBy', cond: { $eq: ['$$this', userObjectId] } } } },
                { $ifNull: ['$perUserLimit', 1] }
              ]
            }
          ]
        }
      },
      { $push: { usedBy: userObjectId } },
      { new: true }
    ).lean();

    return {
      updated: Boolean(couponDoc),
      coupon: couponDoc || null
    };
  }
};

export default couponsService;
