import axios from 'axios';

const adminClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1',
  withCredentials: true,
  timeout: 15000
});

function getAdminAuthHeaders() {
  const token = localStorage.getItem('admin_access_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// ─── User Management ──────────────────────────────────────────────────────

export async function listAllUsers({ role, page = 1, limit = 50 } = {}) {
  const params = { page, limit };
  if (role) params.role = role;
  const response = await adminClient.get('/admin/users', {
    params,
    headers: getAdminAuthHeaders()
  });
  return response.data?.data || { users: [], total: 0, page: 1, pages: 1 };
}

export async function createAdminAccount(payload) {
  const response = await adminClient.post('/admin/users/admin', payload, {
    headers: getAdminAuthHeaders()
  });
  return response.data?.data || null;
}

export async function removeAdminAccount(userId) {
  const response = await adminClient.delete(`/admin/users/admin/${userId}`, {
    headers: getAdminAuthHeaders()
  });
  return response.data?.data || null;
}

export async function deleteCustomerAccount(userId) {
  const response = await adminClient.delete(`/admin/users/customer/${userId}`, {
    headers: getAdminAuthHeaders()
  });
  return response.data?.data || null;
}

export async function setUserActiveStatus(userId, isActive) {
  const response = await adminClient.patch(
    `/admin/users/${userId}/status`,
    { isActive },
    { headers: getAdminAuthHeaders() }
  );
  return response.data?.data || null;
}

export async function updateUserAccount(userId, payload) {
  const response = await adminClient.patch(`/admin/users/${userId}`, payload, {
    headers: getAdminAuthHeaders()
  });
  return response.data?.data || null;
}
