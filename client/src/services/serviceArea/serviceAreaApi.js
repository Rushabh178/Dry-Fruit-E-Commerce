import axios from 'axios';
import httpClient from '../api/httpClient.js';

const adminClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1',
  withCredentials: true,
  timeout: 20000
});
adminClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('admin_access_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
const unwrap = (r) => r.data?.data;

// ── storefront ──
/** { enabled, areas: [{ name, state }], message } — is delivery limited, and to where. */
export const getServiceArea = async () => unwrap(await httpClient.get('/service-area'));
/** { serviceable, restricted, area, message } for one PIN code. */
export const checkPincode = async (pincode) => unwrap(await httpClient.get(`/service-area/check/${encodeURIComponent(pincode)}`));

// ── admin ──
export const serviceAreaAdmin = {
  overview: async () => unwrap(await adminClient.get('/service-area/admin')),
  saveSettings: async (body) => unwrap(await adminClient.put('/service-area/admin/settings', body)),
  saveArea: async (id, body) => unwrap(id ? await adminClient.put(`/service-area/admin/areas/${id}`, body) : await adminClient.post('/service-area/admin/areas', body)),
  deleteArea: async (id) => unwrap(await adminClient.delete(`/service-area/admin/areas/${id}`))
};
