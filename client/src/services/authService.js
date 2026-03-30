import httpClient from './api/httpClient.js';

const authService = {
  async forgotPassword(email) {
    const response = await httpClient.post('/auth/forgot-password', { email });
    return response.data?.data;
  },

  async resetPassword({ email, otp, newPassword }) {
    const response = await httpClient.post('/auth/reset-password', { email, otp, newPassword });
    return response.data?.data;
  },

  async me() {
    const response = await httpClient.get('/auth/me');
    return response.data?.data;
  },

  async login(credentials) {
    const response = await httpClient.post('/auth/login', credentials);
    return response.data?.data;
  },

  async register(payload) {
    const response = await httpClient.post('/auth/register', payload);
    return response.data?.data;
  },

  async loginWithGoogle(googleAuthPayload) {
    const response = await httpClient.post('/auth/google', {
      idToken: googleAuthPayload.idToken,
      provider: 'google',
      profile: {
        email: googleAuthPayload.email,
        fullName: googleAuthPayload.displayName,
        photoURL: googleAuthPayload.photoURL,
        firebaseUid: googleAuthPayload.firebaseUid
      }
    });

    return response.data?.data;
  }
};

export default authService;