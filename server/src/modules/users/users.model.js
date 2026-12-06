import mongoose from 'mongoose';
import { realtimePlugin } from '../../utils/realtime.js';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true },
    role: { type: String, enum: ['user', 'admin', 'superadmin', 'inventory_manager', 'staff', 'delivery'], default: 'user' },
    // Permission group for console staff (see modules/access)
    groupId: { type: mongoose.Schema.Types.ObjectId, ref: 'PermissionGroup', default: null },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

userSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password')) {
    return next();
  }

  this.password = await bcrypt.hash(this.password, 10);
  return next();
});

userSchema.methods.comparePassword = function comparePassword(plainPassword) {
  return bcrypt.compare(plainPassword, this.password);
};

userSchema.plugin(realtimePlugin('access'));

const User = mongoose.models.User || mongoose.model('User', userSchema);

export default User;
