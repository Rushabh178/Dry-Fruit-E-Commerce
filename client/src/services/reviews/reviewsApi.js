import axios from 'axios';
import httpClient from '../api/httpClient.js';

const adminReviewsClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1',
  withCredentials: true,
  timeout: 15000
});

function getAdminAuthHeaders() {
  const token = localStorage.getItem('admin_access_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function getTopReviews(limit = 12) {
  const response = await httpClient.get('/products/reviews/top', { params: { limit } });
  return response.data?.data || [];
}

export async function getAdminReviews() {
  const response = await adminReviewsClient.get('/products/reviews/admin', {
    headers: getAdminAuthHeaders()
  });
  return response.data?.data || [];
}

export async function updateReview(productId, reviewId, payload) {
  const response = await adminReviewsClient.patch(
    `/products/${productId}/reviews/${reviewId}`,
    payload,
    { headers: getAdminAuthHeaders() }
  );
  return response.data?.data;
}
