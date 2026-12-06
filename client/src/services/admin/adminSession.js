export const ADMIN_TOKEN_KEY = 'admin_access_token';

// Roles that may open the admin console, and where each role lands after login.
export const CONSOLE_ROLES = ['admin', 'superadmin', 'inventory_manager', 'staff'];
export const ROLE_HOME = {
  admin: '/admin/dashboard',
  superadmin: '/admin/dashboard',
  inventory_manager: '/admin/orders',
  staff: '/admin/dashboard',
  delivery: '/delivery'
};

export const ROLE_LABELS = {
  admin: 'Admin',
  superadmin: 'Super Admin',
  inventory_manager: 'Inventory Manager',
  staff: 'Staff',
  delivery: 'Delivery'
};

export function decodeJwtPayload(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length < 2) return null;

  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    return JSON.parse(atob(padded));
  } catch (_error) {
    return null;
  }
}

export function getAdminRole() {
  return decodeJwtPayload(localStorage.getItem(ADMIN_TOKEN_KEY))?.role || '';
}

export function clearAdminSession() {
  localStorage.removeItem(ADMIN_TOKEN_KEY);
}
