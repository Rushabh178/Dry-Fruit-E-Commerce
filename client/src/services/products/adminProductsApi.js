import axios from 'axios';

const adminProductsClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1',
  withCredentials: true,
  timeout: 15000
});

function getAdminAuthHeaders() {
  const token = localStorage.getItem('admin_access_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function listAdminProducts() {
  const response = await adminProductsClient.get('/products', {
    headers: getAdminAuthHeaders()
  });
  return response.data?.data || [];
}

export async function createAdminProduct(formData) {
  const response = await adminProductsClient.post('/products', formData, {
    headers: {
      ...getAdminAuthHeaders(),
      'Content-Type': 'multipart/form-data'
    }
  });
  return response.data?.data;
}

export async function updateAdminProduct(productId, formData) {
  const response = await adminProductsClient.put(`/products/${productId}`, formData, {
    headers: {
      ...getAdminAuthHeaders(),
      'Content-Type': 'multipart/form-data'
    }
  });
  return response.data?.data;
}

export async function deleteAdminProduct(productId) {
  const response = await adminProductsClient.delete(`/products/${productId}`, {
    headers: getAdminAuthHeaders()
  });
  return response.data?.data;
}
