import httpClient from '../api/httpClient.js';

export async function getAddressBook() {
  const response = await httpClient.get('/address');
  return response.data?.data || { addresses: [] };
}

export async function createAddress(payload) {
  const response = await httpClient.post('/address', payload);
  return response.data?.data || { addresses: [] };
}

export async function updateAddress(id, payload) {
  const response = await httpClient.put(`/address/${id}`, payload);
  return response.data?.data || { addresses: [] };
}

export async function deleteAddress(id) {
  const response = await httpClient.delete(`/address/${id}`);
  return response.data?.data || { addresses: [] };
}
