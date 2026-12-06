import axios from 'axios';

const client = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1',
  withCredentials: true,
  timeout: 45000
});

function authHeaders() {
  const token = localStorage.getItem('admin_access_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

const unwrap = (response) => response.data?.data;

export async function getStaffSummary() {
  return unwrap(await client.get('/orders/staff/summary', { headers: authHeaders() }));
}

export async function listDeliveryAgents() {
  return unwrap(await client.get('/admin/delivery-agents', { headers: authHeaders() })) || [];
}

export async function assignOrderDelivery(orderId, agentId) {
  return unwrap(await client.post(`/orders/${orderId}/assign`, { agentId }, { headers: authHeaders() }));
}

export async function listMyDeliveryTasks() {
  return unwrap(await client.get('/orders/delivery/mine', { headers: authHeaders() })) || { active: [], completed: [] };
}

export async function startDelivery(orderId) {
  return unwrap(await client.post(`/orders/${orderId}/delivery/start`, null, { headers: authHeaders() }));
}

export async function completeDelivery(orderId, { otp, photo }) {
  const body = new FormData();
  body.append('otp', otp);
  body.append('photo', photo);
  return unwrap(await client.post(`/orders/${orderId}/delivery/complete`, body, { headers: authHeaders() }));
}

export async function cancelDelivery(orderId, { reason, note }) {
  return unwrap(await client.post(`/orders/${orderId}/delivery/cancel`, { reason, note }, { headers: authHeaders() }));
}

export async function broadcastOrderDelivery(orderId) {
  return unwrap(await client.post(`/orders/${orderId}/dispatch`, null, { headers: authHeaders() }));
}

export async function listOpenDeliveryOffers() {
  return unwrap(await client.get('/orders/delivery/open', { headers: authHeaders() })) || [];
}

export async function acceptDeliveryOffer(orderId) {
  return unwrap(await client.post(`/orders/${orderId}/delivery/accept`, null, { headers: authHeaders() }));
}
