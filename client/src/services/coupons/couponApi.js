import httpClient from '../api/httpClient.js';

export async function validateCoupon(code, orderValue) {
  const response = await httpClient.post('/coupons/validate', { code, orderValue });
  return response.data?.data;
}

export async function createCoupon(payload) {
  const response = await httpClient.post('/admin/coupons', payload);
  return response.data?.data;
}

export async function updateCoupon(couponId, payload) {
  const response = await httpClient.put(`/admin/coupons/${couponId}`, payload);
  return response.data?.data;
}

export async function deleteCoupon(couponId) {
  const response = await httpClient.delete(`/admin/coupons/${couponId}`);
  return response.data?.data;
}

export async function getVisibleCoupons() {
  const response = await httpClient.get('/coupons/visible');
  return response.data?.data || [];
}

export async function getAdminCoupons() {
  const response = await httpClient.get('/admin/coupons');
  return response.data?.data || [];
}
