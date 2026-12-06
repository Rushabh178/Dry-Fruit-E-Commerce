// Permission & guard tests. No database needed: services and models are stubbed in memory.
// Run with:  npm test   (node --test)
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import http from 'node:http';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.NODE_ENV = 'test';

const { default: express } = await import('express');
const { default: jwt } = await import('jsonwebtoken');
const { default: env } = await import('../src/config/env.js');
const { globalErrorHandler } = await import('../src/middlewares/error.middleware.js');
const { default: adminRoutes } = await import('../src/modules/admin/admin.routes.js');
const { default: accessRoutes } = await import('../src/modules/access/access.routes.js');
const { default: accessService } = await import('../src/modules/access/access.service.js');
const { default: adminService } = await import('../src/modules/admin/admin.service.js');
const { default: User } = await import('../src/modules/users/users.model.js');
const { default: PermissionGroup } = await import('../src/modules/access/access.model.js');
const { ALL_PERMISSIONS, PERMISSION_SECTIONS, SYSTEM_GROUPS, sanitizePermissions } = await import(
  '../src/modules/access/permissions.catalog.js'
);

const id = (n) => String(n).padStart(24, '0');

// ── fake accounts ────────────────────────────────────────────────────────────
const ACCOUNTS = {
  super:      { id: id(1),  role: 'superadmin', perms: [] },
  admin:      { id: id(2),  role: 'admin',      perms: [] },
  admin2:     { id: id(3),  role: 'admin',      perms: [] },
  viewer:     { id: id(4),  role: 'staff', perms: ['access.view'] },
  accMgr:     { id: id(5),  role: 'staff', perms: ['access.view', 'access.manage', 'orders.view'] },
  staffMgr:   { id: id(6),  role: 'staff', perms: ['staff.view', 'staff.manage', 'orders.view'] },
  userMgr:    { id: id(7),  role: 'staff', perms: ['users.view', 'users.manage'] },
  userViewer: { id: id(8),  role: 'staff', perms: ['users.view'] },
  nobody:     { id: id(9),  role: 'staff', perms: [] },
  smallStaff: { id: id(10), role: 'staff', perms: ['orders.view'] },
  bigStaff:   { id: id(11), role: 'staff', perms: ['orders.view', 'orders.update_status', 'staff.manage'] },
  customer:   { id: id(12), role: 'user',  perms: [] },
  courier:    { id: id(13), role: 'delivery', perms: ['delivery.view'] },
  suspended:  { id: id(14), role: 'staff', perms: ['access.view', 'access.manage'], inactive: true }
};
const byId = new Map(Object.values(ACCOUNTS).map((a) => [a.id, a]));
const GROUPS = {
  small: { _id: id(100), permissions: ['orders.view'] },
  big:   { _id: id(101), permissions: ['orders.view', 'orders.update_status', 'products.edit'] }
};

const lean = (value) => ({ select: () => ({ lean: async () => value }), lean: async () => value });

let server;
let base;

before(async () => {
  accessService.resolveForUser = async (userId, role) => {
    if (role === 'superadmin' || role === 'admin') return { unrestricted: true, permissions: ALL_PERMISSIONS, group: null };
    const account = byId.get(String(userId));
    if (!account || account.inactive) return { unrestricted: false, permissions: [], group: null };
    return { unrestricted: false, permissions: account.perms, group: null };
  };
  User.findById = (userId) => lean(byId.has(String(userId)) ? { _id: userId, role: byId.get(String(userId)).role } : null);
  PermissionGroup.findById = (gid) => lean(Object.values(GROUPS).find((g) => String(g._id) === String(gid)) || null);

  // Controllers/services just report success so the tests exercise the gates only.
  for (const name of ['listUsers', 'createAdmin', 'removeAdmin', 'forceResetAdminPassword', 'updateUser', 'deleteCustomer', 'setUserActive', 'listCustomers', 'setCustomerActive']) {
    adminService[name] = async () => ({ ok: true });
  }
  for (const name of ['listGroups', 'createGroup', 'updateGroup', 'deleteGroup', 'listStaff', 'assignGroup']) {
    accessService[name] = async () => ({ ok: true, permissions: [] });
  }
  accessService.listGroups = async () => Object.values(GROUPS).map((g) => ({ id: String(g._id), permissions: g.permissions }));

  const app = express();
  app.use(express.json());
  app.use('/admin', adminRoutes);
  app.use('/access', accessRoutes);
  app.use(globalErrorHandler);
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server?.close());

async function call(method, path, who, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (who) headers.Authorization = `Bearer ${jwt.sign({ userId: ACCOUNTS[who].id, role: ACCOUNTS[who].role }, env.jwtSecret)}`;
  const res = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  return res.status;
}
const OK = [200, 201];
const expectStatus = async (label, expected, method, path, who, body) => {
  const status = await call(method, path, who, body);
  const good = expected === 'ok' ? OK.includes(status) : status === expected;
  assert.ok(good, `${label}: expected ${expected}, got ${status} (${method} ${path} as ${who})`);
};

// ── catalog ──────────────────────────────────────────────────────────────────
describe('permission catalog', () => {
  it('has unique, well-formed keys', () => {
    assert.equal(new Set(ALL_PERMISSIONS).size, ALL_PERMISSIONS.length);
    for (const key of ALL_PERMISSIONS) assert.match(key, /^[a-z_]+\.[a-z_]+$/);
  });
  it('has Users, Staff and Access control sections', () => {
    const keys = PERMISSION_SECTIONS.map((s) => s.key);
    for (const k of ['users', 'staff', 'access']) assert.ok(keys.includes(k), k);
    for (const p of ['users.view', 'users.manage', 'staff.view', 'staff.manage', 'access.view', 'access.manage']) {
      assert.ok(ALL_PERMISSIONS.includes(p), p);
    }
  });
  it('system groups only use known permissions', () => {
    for (const g of SYSTEM_GROUPS) for (const p of g.permissions) assert.ok(ALL_PERMISSIONS.includes(p), `${g.key}: ${p}`);
  });
  it('built-in groups never receive access / users / staff management', () => {
    for (const g of SYSTEM_GROUPS) {
      for (const p of g.permissions) assert.ok(!/^(access|users|staff)\./.test(p), `${g.key} has ${p}`);
    }
  });
  it('sanitizePermissions drops unknown keys and non-arrays', () => {
    assert.deepEqual(sanitizePermissions(['orders.view', 'bogus.key']), ['orders.view']);
    assert.deepEqual(sanitizePermissions(null), []);
    assert.deepEqual(sanitizePermissions('orders.view'), []);
  });
});

// ── access control routes ────────────────────────────────────────────────────
describe('Access Control routes', () => {
  const reads = ['/access/catalog', '/access/fixed', '/access/groups', '/access/staff'];
  it('anonymous → 401 everywhere', async () => {
    for (const p of reads) await expectStatus('anon', 401, 'GET', p, null);
  });
  it('admin and super admin can read and write', async () => {
    for (const who of ['admin', 'super']) {
      for (const p of reads) await expectStatus(who, 'ok', 'GET', p, who);
      await expectStatus(who, 'ok', 'POST', '/access/groups', who, { name: 'X', permissions: ['access.manage'] });
    }
  });
  it('access.view can read but not change', async () => {
    for (const p of reads) await expectStatus('viewer', 'ok', 'GET', p, 'viewer');
    await expectStatus('viewer', 403, 'POST', '/access/groups', 'viewer', { name: 'X', permissions: [] });
    await expectStatus('viewer', 403, 'PUT', `/access/groups/${id(100)}`, 'viewer', { name: 'Y' });
    await expectStatus('viewer', 403, 'DELETE', `/access/groups/${id(100)}`, 'viewer');
    await expectStatus('viewer', 403, 'PATCH', `/access/staff/${id(10)}/group`, 'viewer', { groupId: id(100) });
  });
  it('no permission → 403 on reads and writes', async () => {
    for (const p of reads) await expectStatus('nobody', 403, 'GET', p, 'nobody');
    await expectStatus('nobody', 403, 'POST', '/access/groups', 'nobody', { name: 'X' });
  });
  it('a customer or suspended staff member is refused', async () => {
    await expectStatus('customer', 403, 'GET', '/access/groups', 'customer');
    await expectStatus('suspended', 403, 'GET', '/access/groups', 'suspended');
  });
  it('access.manage can change groups…', async () => {
    await expectStatus('accMgr', 'ok', 'POST', '/access/groups', 'accMgr', { name: 'Ok', permissions: ['orders.view'] });
    await expectStatus('accMgr', 'ok', 'PUT', `/access/groups/${id(100)}`, 'accMgr', { name: 'Ok2' });
    await expectStatus('accMgr', 'ok', 'DELETE', `/access/groups/${id(100)}`, 'accMgr');
    await expectStatus('accMgr', 'ok', 'PATCH', `/access/staff/${id(10)}/group`, 'accMgr', { groupId: id(100) });
  });
  it('…but cannot escalate', async () => {
    await expectStatus('create above self', 403, 'POST', '/access/groups', 'accMgr', { name: 'Evil', permissions: ['payments.refund'] });
    await expectStatus('update above self', 403, 'PUT', `/access/groups/${id(100)}`, 'accMgr', { permissions: ['orders.view', 'coupons.delete'] });
    await expectStatus('assign stronger group', 403, 'PATCH', `/access/staff/${id(10)}/group`, 'accMgr', { groupId: id(101) });
    await expectStatus('own group', 403, 'PATCH', `/access/staff/${ACCOUNTS.accMgr.id}/group`, 'accMgr', { groupId: id(100) });
  });
  it('staff.manage may list groups (to pick one) but not the matrix or staff access list', async () => {
    await expectStatus('groups', 'ok', 'GET', '/access/groups', 'staffMgr');
    await expectStatus('catalog', 403, 'GET', '/access/catalog', 'staffMgr');
    await expectStatus('staff', 403, 'GET', '/access/staff', 'staffMgr');
  });
});

// ── users & staff routes ─────────────────────────────────────────────────────
describe('Users & Staff routes', () => {
  it('anonymous → 401', async () => {
    await expectStatus('anon', 401, 'GET', '/admin/users?role=user', null);
    await expectStatus('anon', 401, 'POST', '/admin/users/admin', null, {});
  });
  it('list: users.view for customers, staff.view for staff, role required', async () => {
    await expectStatus('userViewer/user', 'ok', 'GET', '/admin/users?role=user', 'userViewer');
    await expectStatus('userViewer/admin', 403, 'GET', '/admin/users?role=admin', 'userViewer');
    await expectStatus('staffMgr/admin', 'ok', 'GET', '/admin/users?role=admin', 'staffMgr');
    await expectStatus('staffMgr/user', 403, 'GET', '/admin/users?role=user', 'staffMgr');
    await expectStatus('nobody', 403, 'GET', '/admin/users?role=user', 'nobody');
    await expectStatus('no role, delegated', 400, 'GET', '/admin/users', 'staffMgr');
    await expectStatus('no role, super', 'ok', 'GET', '/admin/users', 'super');
    await expectStatus('admin', 'ok', 'GET', '/admin/users?role=admin', 'admin');
  });
  it('view-only cannot change customers', async () => {
    await expectStatus('suspend', 403, 'PATCH', `/admin/users/${ACCOUNTS.customer.id}/status`, 'userViewer', { isActive: false });
    await expectStatus('delete', 403, 'DELETE', `/admin/users/customer/${ACCOUNTS.customer.id}`, 'userViewer');
    await expectStatus('edit', 403, 'PATCH', `/admin/users/${ACCOUNTS.customer.id}`, 'userViewer', { name: 'x' });
  });
  it('users.manage can change customers but not staff', async () => {
    await expectStatus('suspend', 'ok', 'PATCH', `/admin/users/${ACCOUNTS.customer.id}/status`, 'userMgr', { isActive: false });
    await expectStatus('delete', 'ok', 'DELETE', `/admin/users/customer/${ACCOUNTS.customer.id}`, 'userMgr');
    await expectStatus('staff suspend', 403, 'PATCH', `/admin/users/${ACCOUNTS.smallStaff.id}/status`, 'userMgr', { isActive: false });
    await expectStatus('create staff', 403, 'POST', '/admin/users/admin', 'userMgr', { name: 'a', email: 'a@b.c', password: 'password1', groupId: id(100) });
  });
  it('staff.manage can create / edit / suspend / remove / reset staff with ≤ its own permissions', async () => {
    const t = ACCOUNTS.smallStaff.id;
    await expectStatus('create', 'ok', 'POST', '/admin/users/admin', 'staffMgr', { name: 'a', email: 'a@b.c', password: 'password1', groupId: id(100) });
    await expectStatus('edit', 'ok', 'PATCH', `/admin/users/${t}`, 'staffMgr', { name: 'n' });
    await expectStatus('suspend', 'ok', 'PATCH', `/admin/users/${t}/status`, 'staffMgr', { isActive: false });
    await expectStatus('reset', 'ok', 'PATCH', `/admin/users/${t}/password`, 'staffMgr', { password: 'password1' });
    await expectStatus('remove', 'ok', 'DELETE', `/admin/users/admin/${t}`, 'staffMgr');
  });
  it('staff.manage cannot create staff without a group, or with a stronger group, or an admin', async () => {
    const body = { name: 'a', email: 'a@b.c', password: 'password1' };
    await expectStatus('no group', 400, 'POST', '/admin/users/admin', 'staffMgr', body);
    await expectStatus('big group', 403, 'POST', '/admin/users/admin', 'staffMgr', { ...body, groupId: id(101) });
    await expectStatus('admin role', 403, 'POST', '/admin/users/admin', 'staffMgr', { ...body, role: 'admin', groupId: id(100) });
  });
  it('staff.manage cannot touch admins, the super admin, itself, or accounts stronger than itself', async () => {
    await expectStatus('admin', 403, 'PATCH', `/admin/users/${ACCOUNTS.admin.id}/status`, 'staffMgr', { isActive: false });
    await expectStatus('admin reset', 403, 'PATCH', `/admin/users/${ACCOUNTS.admin.id}/password`, 'staffMgr', { password: 'password1' });
    await expectStatus('super', 403, 'PATCH', `/admin/users/${ACCOUNTS.super.id}`, 'staffMgr', { name: 'x' });
    await expectStatus('self suspend', 403, 'PATCH', `/admin/users/${ACCOUNTS.staffMgr.id}/status`, 'staffMgr', { isActive: false });
    await expectStatus('self remove', 403, 'DELETE', `/admin/users/admin/${ACCOUNTS.staffMgr.id}`, 'staffMgr');
    await expectStatus('stronger staff reset', 403, 'PATCH', `/admin/users/${ACCOUNTS.bigStaff.id}/password`, 'staffMgr', { password: 'password1' });
    await expectStatus('stronger group on edit', 403, 'PATCH', `/admin/users/${ACCOUNTS.smallStaff.id}`, 'staffMgr', { groupId: id(101) });
  });
  it('a staff manager may change their own name / password', async () => {
    await expectStatus('self edit', 'ok', 'PATCH', `/admin/users/${ACCOUNTS.staffMgr.id}`, 'staffMgr', { name: 'me' });
  });
  it('admin may manage staff and customers but not other admins; nobody touches the super admin', async () => {
    await expectStatus('staff', 'ok', 'PATCH', `/admin/users/${ACCOUNTS.bigStaff.id}/status`, 'admin', { isActive: false });
    await expectStatus('customer', 'ok', 'DELETE', `/admin/users/customer/${ACCOUNTS.customer.id}`, 'admin');
    await expectStatus('other admin', 403, 'PATCH', `/admin/users/${ACCOUNTS.admin2.id}/status`, 'admin', { isActive: false });
    await expectStatus('super', 403, 'PATCH', `/admin/users/${ACCOUNTS.super.id}/status`, 'admin', { isActive: false });
    await expectStatus('super by super', 403, 'PATCH', `/admin/users/${ACCOUNTS.super.id}/status`, 'super', { isActive: false });
  });
  it('super admin may manage admins', async () => {
    await expectStatus('admin suspend', 'ok', 'PATCH', `/admin/users/${ACCOUNTS.admin.id}/status`, 'super', { isActive: false });
    await expectStatus('admin reset', 'ok', 'PATCH', `/admin/users/${ACCOUNTS.admin.id}/password`, 'super', { password: 'password1' });
    await expectStatus('create admin', 'ok', 'POST', '/admin/users/admin', 'super', { name: 'a', email: 'a@b.c', password: 'password1', role: 'admin' });
  });
  it('bad ids and unknown targets are rejected cleanly', async () => {
    await expectStatus('bad id', 400, 'PATCH', '/admin/users/not-an-id/status', 'super', { isActive: true });
    await expectStatus('unknown', 404, 'PATCH', `/admin/users/${id(999)}/status`, 'super', { isActive: true });
  });
  it('delivery staff and customers cannot reach admin routes', async () => {
    await expectStatus('courier', 403, 'GET', '/admin/users?role=user', 'courier');
    await expectStatus('customer', 403, 'GET', '/admin/users?role=user', 'customer');
  });
});
