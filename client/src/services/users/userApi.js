import httpClient from '../api/httpClient.js';

export async function updateMyProfile(payload) {
  const response = await httpClient.patch('/users/me', payload);
  return response.data?.data;
}
