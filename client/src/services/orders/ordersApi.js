import axios from 'axios';
import httpClient from '../api/httpClient.js';

const adminOrdersClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1',
  withCredentials: true,
  timeout: 15000
});

function getAdminAuthHeaders() {
  const token = localStorage.getItem('admin_access_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function listMyOrders() {
  const response = await httpClient.get('/orders/me');
  return response.data?.data || [];
}

export async function listAdminOrders() {
  const response = await adminOrdersClient.get('/orders/admin/all', {
    headers: getAdminAuthHeaders()
  });
  return response.data?.data || [];
}

/** Admin decision on a refund request: { action: 'process' | 'reject', amount?, reason? } */
export async function decideRefund(paymentId, payload) {
  const response = await adminOrdersClient.patch(`/admin/payments/${paymentId}/refund`, payload, {
    headers: getAdminAuthHeaders()
  });
  return response.data?.data;
}

export async function updateOrderStatus(orderId, orderStatus, extra = {}) {
  const response = await adminOrdersClient.patch(
    `/orders/${orderId}/status`,
    { orderStatus, ...extra },
    { headers: getAdminAuthHeaders() }
  );
  return response.data?.data;
}

export async function getOrderTracking(orderId) {
  const response = await httpClient.get(`/orders/${orderId}/tracking`);

  return response.data?.data;
}

/** Saves the customer's tax invoice for a paid order. */
export async function downloadOrderInvoice(orderId) {
  const response = await httpClient.get(`/orders/${orderId}/invoice`, { responseType: 'blob' });
  const name = /filename="([^"]+)"/.exec(response.headers?.['content-disposition'] || '')?.[1] || 'invoice.pdf';
  const url = URL.createObjectURL(response.data);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export async function cancelOrder(orderId, { reason = '', note = '' } = {}) {
  const response = await httpClient.post(`/orders/${orderId}/cancel`, { reason, note });
  return response.data?.data;
}

export async function getProductReviews(productId) {
  const response = await httpClient.get(`/products/${productId}/reviews`);
  const payload = response.data?.data;
  const reviews = Array.isArray(payload) ? payload : payload?.reviews || [];

  return reviews.map((review) => ({
    ...review,
    author: review.author || review.userName || 'Customer'
  }));
}

export async function submitProductReview(productId, payload) {
  const response = await httpClient.post(`/products/${productId}/reviews`, payload);

  return response.data?.data;
}
