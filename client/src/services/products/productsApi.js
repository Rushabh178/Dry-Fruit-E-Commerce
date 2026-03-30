import httpClient from '../api/httpClient.js';

export async function listProducts() {
  const response = await httpClient.get('/products');
  return response.data?.data || [];
}

export async function getProduct(productId) {
  const response = await httpClient.get(`/products/${productId}`);
  return response.data?.data || null;
}