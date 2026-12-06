import mongoose from 'mongoose';
import { realtimePlugin } from '../../utils/realtime.js';

const permissionGroupSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 60 },
    description: { type: String, default: '', trim: true, maxlength: 240 },
    permissions: { type: [String], default: [] },
    // Set for built-in groups; they can be edited but not deleted.
    systemKey: { type: String, default: null, index: true }
  },
  { timestamps: true }
);

permissionGroupSchema.plugin(realtimePlugin('access'));

const PermissionGroup =
  mongoose.models.PermissionGroup || mongoose.model('PermissionGroup', permissionGroupSchema);

export default PermissionGroup;
