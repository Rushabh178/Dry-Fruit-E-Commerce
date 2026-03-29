import httpClient from '../api/httpClient.js';

export async function validateCoupon(code, subtotal) {
  const response = await httpClient.post('/coupons/validate', { code, subtotal });
  return response.data?.data;
}

export async function getCoupons() {
  const response = await httpClient.get('/coupons');
  return response.data?.data || [];
}
