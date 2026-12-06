import axios from 'axios';

const adminDashboardClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1',
  withCredentials: true,
  timeout: 15000
});

function getAdminAuthHeaders() {
  const token = localStorage.getItem('admin_access_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function loginAdmin(credentials) {
  const response = await adminDashboardClient.post('/auth/admin/login', credentials);
  return response.data?.data || null;
}

export async function verifyAdminSession() {
  const response = await adminDashboardClient.get('/admin/status', {
    headers: getAdminAuthHeaders()
  });
  return response.data?.data || null;
}

export async function getAdminDashboardMetrics() {
  const response = await adminDashboardClient.get('/admin/dashboard', {
    headers: getAdminAuthHeaders()
  });

  return response.data?.data || null;
}

export async function getAdminInventoryAlerts() {
  const response = await adminDashboardClient.get('/admin/inventory-alerts', {
    headers: getAdminAuthHeaders()
  });

  return response.data?.data || [];
}

export async function getAdminPaymentReconciliation() {
  const response = await adminDashboardClient.get('/admin/payments/reconciliation', {
    headers: getAdminAuthHeaders()
  });

  return response.data?.data || null;
}

export async function exportAdminSalesReport(format = 'csv') {
  const response = await adminDashboardClient.get('/admin/reports/sales/export', {
    headers: getAdminAuthHeaders(),
    params: { format },
    responseType: 'blob'
  });

  const contentDisposition = response.headers['content-disposition'] || '';
  const match = contentDisposition.match(/filename="?([^";]+)"?/i);
  const fileName = match?.[1] || `sales-report.${format === 'excel' ? 'xls' : 'csv'}`;

  return {
    fileName,
    blob: response.data
  };
}

export async function listAdminOrdersWithAuth() {
  const response = await adminDashboardClient.get('/orders/admin/all', {
    headers: getAdminAuthHeaders()
  });
  return response.data?.data || [];
}

export async function updateAdminOrderStatus(orderId, orderStatus) {
  const response = await adminDashboardClient.patch(
    `/orders/${orderId}/status`,
    { orderStatus },
    { headers: getAdminAuthHeaders() }
  );
  return response.data?.data;
}

export async function listAdminUsers() {
  const response = await adminDashboardClient.get('/admin/customers', {
    headers: getAdminAuthHeaders()
  });
  return response.data?.data || [];
}

export async function setCustomerActive(userId, isActive) {
  const response = await adminDashboardClient.patch(
    `/admin/customers/${userId}/status`,
    { isActive },
    { headers: getAdminAuthHeaders() }
  );
  return response.data?.data || null;
}
