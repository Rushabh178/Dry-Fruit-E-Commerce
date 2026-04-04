import { createApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import authService from './auth.service.js';

export const getAuthStatus = asyncHandler(async (_req, res) => {
  return res.status(200).json(
    createApiResponse({
      message: 'Auth module initialized (MVC).'
    })
  );
});

export const register = asyncHandler(async (req, res) => {
  const data = await authService.register(req.body);

  return res.status(201).json(
    createApiResponse({
      message: 'User registered successfully.',
      data
    })
  );
});

export const login = asyncHandler(async (req, res) => {
  const data = await authService.login(req.body);

  return res.status(200).json(
    createApiResponse({
      message: 'Login successful.',
      data
    })
  );
});

export const adminLogin = asyncHandler(async (req, res) => {
  const data = await authService.loginAdmin(req.body);

  return res.status(200).json(
    createApiResponse({
      message: 'Admin login successful.',
      data
    })
  );
});

export const googleLogin = asyncHandler(async (req, res) => {
  const data = await authService.loginWithGoogle(req.body);

  return res.status(200).json(
    createApiResponse({
      message: 'Google login successful.',
      data
    })
  );
});

export const me = asyncHandler(async (req, res) => {
  const data = await authService.me(req.user);

  return res.status(200).json(
    createApiResponse({
      message: 'Current user fetched successfully.',
      data
    })
  );
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const data = await authService.forgotPassword(req.body);
  return res.status(200).json(createApiResponse({ message: data.message, data }));
});

export const resetPassword = asyncHandler(async (req, res) => {
  const data = await authService.resetPassword(req.body);
  return res.status(200).json(createApiResponse({ message: data.message, data }));
});
