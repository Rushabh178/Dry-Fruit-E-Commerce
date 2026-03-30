import { createApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import addressService from './address.service.js';

export const getAddressBook = asyncHandler(async (req, res) => {
  const data = await addressService.getAddressBook(req.user?.userId);
  return res.status(200).json(createApiResponse({ message: 'Address book fetched successfully.', data }));
});

export const addAddress = asyncHandler(async (req, res) => {
  const data = await addressService.addAddress(req.user?.userId, req.body);
  return res.status(201).json(createApiResponse({ message: 'Address saved successfully.', data }));
});

export const updateAddress = asyncHandler(async (req, res) => {
  const data = await addressService.updateAddress(req.user?.userId, req.params.id, req.body);
  return res.status(200).json(createApiResponse({ message: 'Address updated successfully.', data }));
});

export const deleteAddress = asyncHandler(async (req, res) => {
  const data = await addressService.deleteAddress(req.user?.userId, req.params.id);
  return res.status(200).json(createApiResponse({ message: 'Address deleted successfully.', data }));
});
