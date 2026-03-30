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
