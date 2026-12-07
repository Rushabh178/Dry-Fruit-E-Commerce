import axios from 'axios';
import httpClient from '../api/httpClient.js';

// Admin-authenticated client — reads the same token key used by the admin login flow
const adminClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1',
  withCredentials: true,
  timeout: 15000
});

adminClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('admin_access_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// ─── Public ───────────────────────────────────────────────────────────────

export async function getHomepageSettings() {
  const response = await httpClient.get('/site/homepage');
  return response.data?.data || null;
}

export async function updateProductDefaults(payload) {
  const response = await adminClient.patch('/site/product-defaults', payload);
  return response.data?.data || null;
}

// ─── Admin: Hero ──────────────────────────────────────────────────────────

export async function updateHeroSettings(formData) {
  const response = await adminClient.patch('/site/hero', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  });
  return response.data?.data || null;
}

// ─── Admin: Sale ──────────────────────────────────────────────────────────

export async function getSaleSettings() {
  const response = await adminClient.get('/site/sale');
  return response.data?.data || null;
}

export async function updateSaleSettings(payload) {
  const response = await adminClient.patch('/site/sale', payload);
  return response.data?.data || null;
}

// ─── Admin: Visibility ────────────────────────────────────────────────────

export async function updateVisibilitySettings(payload) {
  const response = await adminClient.patch('/site/visibility', payload);
  return response.data?.data || null;
}

// ─── Admin: Featured Categories ───────────────────────────────────────────

export async function updateFeaturedCategories(categories) {
  const response = await adminClient.patch('/site/categories/featured', { categories });
  return response.data?.data || null;
}

// ─── Admin: Homepage layout ───────────────────────────────────────────────

export async function updateHomepageLayout(payload) {
  const response = await adminClient.patch('/site/layout', payload);
  return response.data?.data || null;
}

export async function uploadHomepageImage(file) {
  const fd = new FormData();
  fd.append('image', file);
  const response = await adminClient.post('/site/images', fd, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 60000 });
  return response.data?.data?.url || '';
}

// ─── Admin: Banners ───────────────────────────────────────────────────────

export async function listBanners() {
  const response = await adminClient.get('/site/banners');
  return response.data?.data || [];
}

export async function addBanner(formData) {
  const response = await adminClient.post('/site/banners', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  });
  return response.data?.data || null;
}

export async function updateBanner(bannerId, formData) {
  const isFormData = formData instanceof FormData;
  const response = await adminClient.patch(`/site/banners/${bannerId}`, formData, {
    headers: isFormData ? { 'Content-Type': 'multipart/form-data' } : {}
  });
  return response.data?.data || null;
}

export async function deleteBanner(bannerId) {
  const response = await adminClient.delete(`/site/banners/${bannerId}`);
  return response.data?.data || null;
}
