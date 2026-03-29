import httpClient from '../api/httpClient.js';

export async function getOrderTracking(orderId) {
  const response = await httpClient.get(`/orders/${orderId}/tracking`);

  return response.data?.data;
}

export async function getProductReviews(productId) {
  const response = await httpClient.get(`/products/${productId}/reviews`);
  return response.data?.data || [];
}

export async function submitProductReview(productId, payload) {
  const response = await httpClient.post(`/products/${productId}/reviews`, payload);

  return response.data?.data;
}
