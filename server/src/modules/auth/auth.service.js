import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import env from '../../config/env.js';
import User from '../users/users.model.js';

function sanitizeUser(userDoc) {
  return {
    id: String(userDoc._id),
    fullName: userDoc.fullName,
    email: userDoc.email,
    role: userDoc.role
  };
}

function signAccessToken(userDoc) {
  return jwt.sign(
    {
      userId: String(userDoc._id),
      role: userDoc.role
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

const authService = {
  async register(payload) {
    const email = String(payload.email || '').trim().toLowerCase();
    const fullName = String(payload.fullName || '').trim();
    const password = String(payload.password || '');

    if (!fullName || !email || !password) {
      const error = new Error('fullName, email, and password are required.');
      error.statusCode = 400;
      throw error;
    }

    const existingUser = await User.findOne({ email }).lean();
    if (existingUser) {
      const error = new Error('Email is already registered.');
      error.statusCode = 409;
      throw error;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const createdUser = await User.create({
      fullName,
      email,
      passwordHash,
      role: 'user'
    });

    return {
      user: sanitizeUser(createdUser),
      token: signAccessToken(createdUser)
    };
  },

  async login(payload) {
    const email = String(payload.email || '').trim().toLowerCase();
    const password = String(payload.password || '');

    if (!email || !password) {
      const error = new Error('email and password are required.');
      error.statusCode = 400;
      throw error;
    }

    const user = await User.findOne({ email });
    if (!user || !user.isActive) {
      const error = new Error('Invalid credentials.');
      error.statusCode = 401;
      throw error;
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      const error = new Error('Invalid credentials.');
      error.statusCode = 401;
      throw error;
    }

    return {
      user: sanitizeUser(user),
      token: signAccessToken(user)
    };
  },

  async me(user) {
    if (!user?.userId) {
      const error = new Error('Authentication required.');
      error.statusCode = 401;
      throw error;
    }

    const existingUser = await User.findById(user.userId).lean();
    if (!existingUser || !existingUser.isActive) {
      const error = new Error('User not found.');
      error.statusCode = 404;
      throw error;
    }

    return sanitizeUser(existingUser);
  }
};

export default authService;
