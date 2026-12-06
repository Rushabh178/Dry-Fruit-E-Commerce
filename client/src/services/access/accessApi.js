import axios from 'axios';
import { ADMIN_TOKEN_KEY } from '../admin/adminSession.js';

const client = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1',
  timeout: 15000
});
client.interceptors.request.use((config) => {
  const token = localStorage.getItem(ADMIN_TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
const data = (r) => r.data?.data;

export const getMyAccess = () => client.get('/access/me').then(data);
export const getPermissionCatalog = () => client.get('/access/catalog').then(data);
export const listGroups = () => client.get('/access/groups').then(data);
export const createGroup = (payload) => client.post('/access/groups', payload).then(data);
export const updateGroup = (id, payload) => client.put(`/access/groups/${id}`, payload).then(data);
export const deleteGroup = (id) => client.delete(`/access/groups/${id}`).then(data);
export const listStaffAccess = () => client.get('/access/staff').then(data);
export const assignStaffGroup = (userId, groupId) =>
  client.patch(`/access/staff/${userId}/group`, { groupId: groupId || null }).then(data);
export const getFixedAccess = () => client.get('/access/fixed').then(data);
