import { createApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import usersService from './users.service.js';

export const getUsersStatus = asyncHandler(async (_req, res) => {
  return res.status(200).json(createApiResponse({ message: 'Users module initialized (MVC).' }));
});

export const listUsers = asyncHandler(async (_req, res) => {
  const data = await usersService.list();
  return res.status(200).json(createApiResponse({ message: 'Users fetched successfully.', data }));
});

export const getUserById = asyncHandler(async (req, res) => {
  const data = await usersService.getById(req.params.userId);
  return res.status(200).json(createApiResponse({ message: 'User details fetched successfully.', data }));
});

export const updateMyProfile = asyncHandler(async (req, res) => {
  const data = await usersService.updateProfile(req.user?.userId, req.body);
  return res.status(200).json(createApiResponse({ message: 'Profile updated successfully.', data }));
});
