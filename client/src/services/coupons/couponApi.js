import axios from 'axios';
import httpClient from '../api/httpClient.js';

const adminCouponsClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1',
  withCredentials: true,
  timeout: 15000
});

function getAdminAuthHeaders() {
  const token = localStorage.getItem('admin_access_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function validateCoupon(code, orderValue) {
  const response = await httpClient.post('/coupons/validate', { code, orderValue });
  return response.data?.data;
}

export async function getAdminCoupons() {
  const response = await adminCouponsClient.get('/coupons', {
    headers: getAdminAuthHeaders()
  });
  return response.data?.data || [];
}

export async function createCoupon(payload) {
  const response = await adminCouponsClient.post('/coupons', payload, {
    headers: getAdminAuthHeaders()
  });
  return response.data?.data;
}

export async function updateCoupon(couponId, payload) {
  const response = await adminCouponsClient.put(`/coupons/${couponId}`, payload, {
    headers: getAdminAuthHeaders()
  });
  return response.data?.data;
}

export async function deleteCoupon(couponId) {
  const response = await adminCouponsClient.delete(`/coupons/${couponId}`, {
    headers: getAdminAuthHeaders()
  });
  return response.data?.data;
}

export async function getVisibleCoupons() {
  const response = await httpClient.get('/coupons/visible');
  return response.data?.data || [];
}
