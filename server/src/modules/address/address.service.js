import mongoose from 'mongoose';
import AddressBook from './address.model.js';

function createError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function normalizeAddressPayload(payload = {}) {
  const normalizedType = String(payload.type || 'home').trim().toLowerCase();

  return {
    fullName: String(payload.fullName || '').trim(),
    phone: String(payload.phone || '').trim(),
    pincode: String(payload.pincode || '').trim(),
    city: String(payload.city || '').trim(),
    state: String(payload.state || '').trim(),
    street: String(payload.street || '').trim(),
    landmark: String(payload.landmark || '').trim(),
    type: normalizedType === 'work' ? 'office' : normalizedType,
    isDefault: Boolean(payload.isDefault)
  };
}

function ensureDefaultAddress(addresses) {
  if (!addresses.length) {
    return;
  }

  const hasDefault = addresses.some((address) => address.isDefault);
  if (!hasDefault) {
    addresses[0].isDefault = true;
  }
}

function validateOwnership(userId) {
  if (!mongoose.Types.ObjectId.isValid(String(userId || ''))) {
    throw createError('Invalid user context.', 401);
  }
}

const addressService = {
  async getAddressBook(userId) {
    validateOwnership(userId);

    const addressBook = await AddressBook.findOne({ user: userId }).lean();

    return {
      user: userId,
      addresses: addressBook?.addresses || []
    };
  },

  async addAddress(userId, payload) {
    validateOwnership(userId);

    const nextAddress = normalizeAddressPayload(payload);

    const addressBook = await AddressBook.findOneAndUpdate(
      { user: userId },
      { $setOnInsert: { user: userId } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    if (nextAddress.isDefault) {
      addressBook.addresses.forEach((address) => {
        address.isDefault = false;
      });
    }

    if (addressBook.addresses.length === 0) {
      nextAddress.isDefault = true;
    }

    addressBook.addresses.push(nextAddress);
    ensureDefaultAddress(addressBook.addresses);
    await addressBook.save();

    return {
      user: userId,
      addresses: addressBook.addresses
    };
  },

  async updateAddress(userId, addressId, payload) {
    validateOwnership(userId);

    if (!mongoose.Types.ObjectId.isValid(String(addressId || ''))) {
      throw createError('Invalid address id.');
    }

    const addressBook = await AddressBook.findOne({ user: userId });
    if (!addressBook) {
      throw createError('Address book not found.', 404);
    }

    const address = addressBook.addresses.id(addressId);
    if (!address) {
      throw createError('Address not found.', 404);
    }

    const updates = normalizeAddressPayload({ ...address.toObject(), ...payload });

    if (updates.isDefault) {
      addressBook.addresses.forEach((item) => {
        item.isDefault = false;
      });
    }

    address.fullName = updates.fullName;
    address.phone = updates.phone;
    address.pincode = updates.pincode;
    address.city = updates.city;
    address.state = updates.state;
    address.street = updates.street;
    address.landmark = updates.landmark;
    address.type = updates.type;
    address.isDefault = updates.isDefault;

    ensureDefaultAddress(addressBook.addresses);
    await addressBook.save();

    return {
      user: userId,
      addresses: addressBook.addresses
    };
  },

  async deleteAddress(userId, addressId) {
    validateOwnership(userId);

    if (!mongoose.Types.ObjectId.isValid(String(addressId || ''))) {
      throw createError('Invalid address id.');
    }

    const addressBook = await AddressBook.findOne({ user: userId });
    if (!addressBook) {
      throw createError('Address book not found.', 404);
    }

    const address = addressBook.addresses.id(addressId);
    if (!address) {
      throw createError('Address not found.', 404);
    }

    const wasDefault = Boolean(address.isDefault);
    address.deleteOne();

    if (wasDefault && addressBook.addresses.length > 0) {
      addressBook.addresses[0].isDefault = true;
    }

    await addressBook.save();

    return {
      user: userId,
      addresses: addressBook.addresses
    };
  }
};

export default addressService;
