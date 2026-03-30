import httpClient from '../api/httpClient.js';

export async function listMyOrders() {
  const response = await httpClient.get('/orders/me');
  return response.data?.data || [];
}

export async function listAdminOrders() {
  const response = await httpClient.get('/orders/admin/all');
  return response.data?.data || [];
}

export async function updateOrderStatus(orderId, orderStatus) {
  const response = await httpClient.patch(`/orders/${orderId}/status`, { orderStatus });
  return response.data?.data;
}

export async function getOrderTracking(orderId) {
  const response = await httpClient.get(`/orders/${orderId}/tracking`);

  return response.data?.data;
}

export async function cancelOrder(orderId) {
  const response = await httpClient.post(`/orders/${orderId}/cancel`);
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
