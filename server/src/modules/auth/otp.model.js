import mongoose from 'mongoose';

const otpSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    lowercase: true,
    trim: true,
    index: true
  },
  code: {
    type: String,
    required: true
  },
  purpose: {
    type: String,
    enum: ['password_reset'],
    default: 'password_reset'
  },
  attempts: {
    type: Number,
    default: 0
  },
  expiresAt: {
    type: Date,
    required: true,
    expires: 0 // MongoDB TTL: document is deleted when expiresAt is reached
  }
});

const Otp = mongoose.models.Otp || mongoose.model('Otp', otpSchema);

export default Otp;
