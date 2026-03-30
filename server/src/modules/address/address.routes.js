import { Router } from 'express';
import { protect } from '../../middlewares/auth.middleware.js';
import { addAddress, deleteAddress, getAddressBook, updateAddress } from './address.controller.js';
import { addressValidation } from './address.validation.js';

const addressRoutes = Router();

addressRoutes.use(protect);

addressRoutes.get('/', getAddressBook);
addressRoutes.post('/', addressValidation.create, addAddress);
addressRoutes.put('/:id', addressValidation.update, updateAddress);
addressRoutes.delete('/:id', addressValidation.remove, deleteAddress);

export default addressRoutes;
