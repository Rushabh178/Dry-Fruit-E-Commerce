import httpClient from '../api/httpClient.js';

export async function fetchWishlist() {
  const response = await httpClient.get('/wishlist');
  return response.data?.data || { products: [], count: 0 };
}

export async function addWishlistItem(productId) {
  const response = await httpClient.post('/wishlist/add', { productId });
  return response.data?.data || { products: [], count: 0 };
}

export async function removeWishlistItem(productId) {
  const response = await httpClient.delete(`/wishlist/remove/${productId}`);
  return response.data?.data || { products: [], count: 0 };
}