import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';
import jwt from 'jsonwebtoken';
import env from '../../config/env.js';
import { sendOtpEmail } from '../../utils/emailService.js';
import Otp from './otp.model.js';
import User from '../users/users.model.js';

const googleClient = new OAuth2Client(env.googleClientId || undefined);
// Roles allowed to sign in through the staff/admin login page.
const ADMIN_ROLES = ['admin', 'superadmin', 'inventory_manager', 'staff', 'delivery'];

function sanitizeUser(userDoc) {
  return {
    id: String(userDoc._id),
    name: userDoc.name,
    // alias kept to avoid breaking older frontend payload consumers
    fullName: userDoc.name,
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

function createUnauthorizedError(message) {
  const error = new Error(message);
  error.statusCode = 401;
  return error;
}

function normalizeGoogleClientProfile(profile) {
  if (!profile || typeof profile !== 'object') {
    return null;
  }

  const fullName = String(profile.fullName || profile.name || '').trim();
  const email = String(profile.email || '').trim().toLowerCase();

  return {
    fullName,
    email
  };
}

async function verifyGoogleIdToken(idToken) {
  if (!env.googleClientId) {
    const error = new Error('Google login is not configured on server. Set GOOGLE_CLIENT_ID in server/.env and restart backend.');
    error.statusCode = 400;
    throw error;
  }

  if (String(env.googleClientId).startsWith('your_')) {
    const error = new Error('GOOGLE_CLIENT_ID is using a placeholder value. Set the real Google Web Client ID in server/.env.');
    error.statusCode = 400;
    throw error;
  }

  let ticket;
  try {
    ticket = await googleClient.verifyIdToken({
      idToken,
      audience: env.googleClientId
    });
  } catch (_error) {
    throw createUnauthorizedError('Google token verification failed. Ensure GOOGLE_CLIENT_ID matches your Firebase Web app OAuth client ID.');
  }

  const payload = ticket.getPayload();
  if (!payload?.email || !payload?.sub) {
    throw createUnauthorizedError('Invalid Google token payload.');
  }

  if (payload.email_verified === false) {
    throw createUnauthorizedError('Google email is not verified.');
  }

  return {
    email: String(payload.email).toLowerCase(),
    name: String(payload.name || payload.given_name || 'Google User').trim(),
    googleSub: String(payload.sub)
  };
}

const authService = {
  async register(payload) {
    const email = String(payload.email || '').trim().toLowerCase();
    const name = String(payload.name || payload.fullName || '').trim();
    const password = String(payload.password || '');

    if (!name || !email || !password) {
      const error = new Error('name, email, and password are required.');
      error.statusCode = 400;
      throw error;
    }

    const existingUser = await User.findOne({ email }).lean();
    if (existingUser) {
      const error = new Error('Email is already registered.');
      error.statusCode = 409;
      throw error;
    }

    const createdUser = await User.create({
      name,
      email,
      password,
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

    const isPasswordValid = await user.comparePassword(password);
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

  async loginAdmin(payload) {
    const session = await this.login(payload);

    if (!ADMIN_ROLES.includes(String(session.user?.role || '').trim().toLowerCase())) {
      const error = new Error('This account does not have admin access.');
      error.statusCode = 403;
      throw error;
    }

    return session;
  },

  async loginWithGoogle(payload) {
    if (!payload || typeof payload !== 'object') {
      const error = new Error('Google auth payload is required.');
      error.statusCode = 400;
      throw error;
    }

    const email = String(payload.email || '').trim().toLowerCase();
    const name = String(payload.name || '').trim() || 'Google User';
    const googleId = String(payload.googleId || '').trim();

    if (!email || !googleId) {
      const error = new Error('email and googleId are required.');
      error.statusCode = 400;
      throw error;
    }

    let user = await User.findOne({ email });

    if (!user) {
      // First Google login — create account automatically
      user = await User.create({
        name,
        email,
        password: `google:${googleId}:${randomBytes(24).toString('hex')}`,
        role: 'user'
      });
    } else if (!user.isActive) {
      throw createUnauthorizedError('User account is inactive.');
    } else {
      // Update name if it was blank or default
      const currentName = String(user.name || '').trim();
      if ((!currentName || currentName === 'Google User') && name && name !== 'Google User') {
        user.name = name;
        await user.save();
      }
    }

    return {
      user: sanitizeUser(user),
      token: signAccessToken(user)
    };
  },

  async forgotPassword({ email }) {
    const normalizedEmail = String(email || '').trim().toLowerCase();

    if (!normalizedEmail || !/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      const error = new Error('A valid email is required.');
      error.statusCode = 400;
      throw error;
    }

    // Always respond with success even if email is not registered (prevents user enumeration)
    const user = await User.findOne({ email: normalizedEmail }).lean();
    if (!user || !user.isActive) {
      return { message: 'If that email is registered, an OTP has been sent.' };
    }

    // Delete any existing OTP for this email
    await Otp.deleteMany({ email: normalizedEmail, purpose: 'password_reset' });

    const code = String(Math.floor(100000 + Math.random() * 900000));
    const hashed = await bcrypt.hash(code, 10);

    await Otp.create({
      email: normalizedEmail,
      code: hashed,
      purpose: 'password_reset',
      expiresAt: new Date(Date.now() + 15 * 60 * 1000) // 15 minutes
    });

    await sendOtpEmail({ to: normalizedEmail, otp: code });

    return { message: 'If that email is registered, an OTP has been sent.' };
  },

  async resetPassword({ email, otp, newPassword }) {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const code = String(otp || '').trim();
    const password = String(newPassword || '');

    if (!normalizedEmail || !code || !password) {
      const error = new Error('email, otp, and newPassword are required.');
      error.statusCode = 400;
      throw error;
    }

    if (password.length < 6) {
      const error = new Error('newPassword must be at least 6 characters.');
      error.statusCode = 400;
      throw error;
    }

    const otpDoc = await Otp.findOne({ email: normalizedEmail, purpose: 'password_reset' })
      .sort({ createdAt: -1 });

    if (!otpDoc) {
      const error = new Error('OTP is invalid or has expired. Please request a new one.');
      error.statusCode = 400;
      throw error;
    }

    // Rate limit: max 5 wrong attempts
    if (otpDoc.attempts >= 5) {
      await otpDoc.deleteOne();
      const error = new Error('Too many failed attempts. Please request a new OTP.');
      error.statusCode = 429;
      throw error;
    }

    const isValid = await bcrypt.compare(code, otpDoc.code);
    if (!isValid) {
      otpDoc.attempts += 1;
      await otpDoc.save();
      const error = new Error('Incorrect OTP. Please try again.');
      error.statusCode = 400;
      throw error;
    }

    // OTP is correct - delete it and update password
    await otpDoc.deleteOne();

    const user = await User.findOne({ email: normalizedEmail });
    if (!user || !user.isActive) {
      const error = new Error('User not found.');
      error.statusCode = 404;
      throw error;
    }

    user.password = password; // will be hashed by pre-save hook
    await user.save();

    return { message: 'Password reset successfully. You can now log in.' };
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
