import mongoose from 'mongoose';
import User from '../users/users.model.js';
import PermissionGroup from './access.model.js';
import { ALL_PERMISSIONS, SYSTEM_GROUPS, sanitizePermissions } from './permissions.catalog.js';

// Roles that are NEVER restricted by groups.
const UNRESTRICTED_ROLES = ['superadmin', 'admin'];
// Roles whose permissions come from a group.
const GROUPED_ROLES = ['staff', 'inventory_manager', 'delivery'];
// Roles that fall back to a built-in group when no group is chosen.
const DEFAULT_GROUP_KEY = { inventory_manager: 'inventory_manager', delivery: 'delivery_person' };

/** Account type that matches a group: delivery-only groups → delivery app, everything else → console staff. */
export function roleForPermissions(permissions = []) {
  const list = permissions || [];
  return list.length > 0 && list.every((p) => String(p).startsWith('delivery.')) ? 'delivery' : 'staff';
}

function fail(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function toGroup(doc, memberCount = 0) {
  return {
    id: String(doc._id),
    name: doc.name,
    description: doc.description || '',
    permissions: doc.permissions || [],
    isSystem: Boolean(doc.systemKey),
    memberCount
  };
}

const accessService = {
  UNRESTRICTED_ROLES,
  GROUPED_ROLES,

  /** Create the built-in groups if they are missing (never overwrites edits). */
  async ensureSystemGroups() {
    for (const group of SYSTEM_GROUPS) {
      const exists = await PermissionGroup.findOne({ systemKey: group.key });
      if (!exists) {
        await PermissionGroup.create({
          name: group.name,
          description: group.description,
          permissions: group.permissions,
          systemKey: group.key
        }).catch(() => null); // name clash with a user group → skip
      }
    }
  },

  /** Effective permissions for a token payload / user. */
  async resolveForUser(userId, role) {
    if (UNRESTRICTED_ROLES.includes(role)) {
      return { unrestricted: true, permissions: ALL_PERMISSIONS, group: null };
    }
    if (!GROUPED_ROLES.includes(role)) {
      return { unrestricted: false, permissions: [], group: null };
    }

    const user = await User.findById(userId).select('groupId role isActive').lean();
    if (!user || user.isActive === false) {
      return { unrestricted: false, permissions: [], group: null };
    }

    let group = user.groupId ? await PermissionGroup.findById(user.groupId).lean() : null;
    // Inventory managers / delivery partners without an explicit group use their built-in one.
    if (!group && DEFAULT_GROUP_KEY[role]) {
      group = await PermissionGroup.findOne({ systemKey: DEFAULT_GROUP_KEY[role] }).lean();
    }
    return {
      unrestricted: false,
      permissions: group ? sanitizePermissions(group.permissions) : [],
      group: group ? { id: String(group._id), name: group.name } : null
    };
  },

  async listGroups() {
    const [groups, counts] = await Promise.all([
      PermissionGroup.find().sort({ systemKey: -1, name: 1 }).lean(),
      User.aggregate([
        { $match: { groupId: { $ne: null } } },
        { $group: { _id: '$groupId', n: { $sum: 1 } } }
      ])
    ]);
    const byId = new Map(counts.map((c) => [String(c._id), c.n]));
    return groups.map((g) => toGroup(g, byId.get(String(g._id)) || 0));
  },

  async createGroup(payload) {
    const name = String(payload.name || '').trim();
    if (!name) throw fail('Group name is required.');
    if (await PermissionGroup.exists({ name })) throw fail('A group with this name already exists.', 409);
    const doc = await PermissionGroup.create({
      name,
      description: String(payload.description || '').trim(),
      permissions: sanitizePermissions(payload.permissions)
    });
    return toGroup(doc);
  },

  async updateGroup(groupId, payload) {
    if (!mongoose.Types.ObjectId.isValid(String(groupId))) throw fail('Invalid group id.');
    const doc = await PermissionGroup.findById(groupId);
    if (!doc) throw fail('Group not found.', 404);

    if (payload.name !== undefined) {
      const name = String(payload.name).trim();
      if (!name) throw fail('Group name is required.');
      if (name !== doc.name && (await PermissionGroup.exists({ name }))) {
        throw fail('A group with this name already exists.', 409);
      }
      doc.name = name;
    }
    if (payload.description !== undefined) doc.description = String(payload.description).trim();
    if (payload.permissions !== undefined) doc.permissions = sanitizePermissions(payload.permissions);
    await doc.save();
    return toGroup(doc, await User.countDocuments({ groupId: doc._id }));
  },

  async deleteGroup(groupId) {
    if (!mongoose.Types.ObjectId.isValid(String(groupId))) throw fail('Invalid group id.');
    const doc = await PermissionGroup.findById(groupId);
    if (!doc) throw fail('Group not found.', 404);
    if (doc.systemKey) throw fail('Built-in groups cannot be deleted (you can edit their permissions).', 409);
    const members = await User.countDocuments({ groupId: doc._id });
    if (members > 0) throw fail(`Move the ${members} member(s) to another group first.`, 409);
    await doc.deleteOne();
    return { id: String(groupId) };
  },

  async listStaff() {
    const users = await User.find({ role: { $in: ['staff', 'inventory_manager', 'delivery', 'admin'] } })
      .sort({ name: 1 })
      .select('name email role isActive groupId')
      .lean();
    const groups = await PermissionGroup.find().select('name systemKey').lean();
    const byId = new Map(groups.map((g) => [String(g._id), g]));
    return users.map((u) => {
      const explicit = u.groupId ? byId.get(String(u.groupId)) : null;
      const fallbackKey = DEFAULT_GROUP_KEY[u.role];
      const effective = explicit || (fallbackKey ? groups.find((g) => g.systemKey === fallbackKey) : null);
      return {
        id: String(u._id),
        name: u.name,
        email: u.email,
        role: u.role,
        isActive: u.isActive,
        groupId: explicit ? String(explicit._id) : '',
        groupName: effective?.name || ''
      };
    });
  },

  async assignGroup(userId, groupId) {
    if (!mongoose.Types.ObjectId.isValid(String(userId))) throw fail('Invalid user id.');
    const user = await User.findById(userId);
    if (!user) throw fail('User not found.', 404);
    if (!GROUPED_ROLES.includes(user.role)) {
      throw fail(
        UNRESTRICTED_ROLES.includes(user.role)
          ? 'Admins and super admins always have full access; groups do not apply.'
          : 'Groups only apply to console staff accounts.'
      );
    }
    if (!groupId) {
      user.groupId = null;
    } else {
      const group = mongoose.Types.ObjectId.isValid(String(groupId)) ? await PermissionGroup.findById(groupId).lean() : null;
      if (!group) throw fail('Group not found.', 404);
      user.groupId = groupId;
      // The group decides the account type (delivery app vs admin console).
      user.role = roleForPermissions(group.permissions);
    }
    await user.save();
    return { id: String(user._id), groupId: user.groupId ? String(user.groupId) : '' };
  }
};

export default accessService;
