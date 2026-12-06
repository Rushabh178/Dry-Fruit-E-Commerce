import axios from 'axios';

const client = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1',
  withCredentials: true,
  timeout: 20000
});

function auth() {
  const token = localStorage.getItem('admin_access_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function getFinanceSummary() {
  const response = await client.get('/admin/finance/summary', { headers: auth() });
  return response.data?.data;
}

export async function listFinanceRefunds(params) {
  const response = await client.get('/admin/finance/refunds', { headers: auth(), params });
  return response.data?.data;
}

export async function downloadFinanceCsv(params) {
  const response = await client.get('/admin/finance/refunds/export', {
    headers: auth(),
    params,
    responseType: 'blob'
  });
  const url = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = `refunds-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
