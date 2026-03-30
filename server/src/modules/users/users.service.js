import mongoose from 'mongoose';
import User from './users.model.js';

function buildError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function sanitizeUser(userDoc) {
  return {
    id: String(userDoc._id),
    name: userDoc.name,
    fullName: userDoc.name,
    email: userDoc.email,
    role: userDoc.role,
    isActive: userDoc.isActive,
    createdAt: userDoc.createdAt,
    updatedAt: userDoc.updatedAt
  };
}

function assertObjectId(id, fieldName = 'id') {
  if (!mongoose.Types.ObjectId.isValid(String(id || ''))) {
    throw buildError(`Invalid ${fieldName}.`, 400);
  }
}

const usersService = {
  async list() {
    const users = await User.find({}).sort({ createdAt: -1 }).lean();
    return users.map(sanitizeUser);
  },

  async getById(userId) {
    assertObjectId(userId, 'userId');
    const user = await User.findById(userId).lean();
    if (!user) {
      throw buildError('User not found.', 404);
    }

    return sanitizeUser(user);
  },

  async updateProfile(userId, payload) {
    assertObjectId(userId, 'userId');

    const update = {};
    if (payload.name !== undefined || payload.fullName !== undefined) {
      update.name = String(payload.name || payload.fullName || '').trim();
    }
    if (payload.email !== undefined) {
      update.email = String(payload.email || '').trim().toLowerCase();
    }

    if (Object.keys(update).length === 0) {
      throw buildError('No valid profile fields provided.', 400);
    }

    const existingWithEmail = update.email
      ? await User.findOne({ email: update.email, _id: { $ne: userId } }).lean()
      : null;

    if (existingWithEmail) {
      throw buildError('Email is already in use.', 409);
    }

    const user = await User.findByIdAndUpdate(userId, update, {
      new: true,
      runValidators: true
    }).lean();

    if (!user) {
      throw buildError('User not found.', 404);
    }

    return sanitizeUser(user);
  }
};

export default usersService;
