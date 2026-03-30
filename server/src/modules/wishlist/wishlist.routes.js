import { Router } from 'express';
import { protect } from '../../middlewares/auth.middleware.js';
import { addToWishlist, getWishlist, removeFromWishlist } from './wishlist.controller.js';
import { wishlistValidation } from './wishlist.validation.js';

const wishlistRoutes = Router();

wishlistRoutes.use(protect);

wishlistRoutes.get('/', getWishlist);
wishlistRoutes.post('/add', wishlistValidation.add, addToWishlist);
wishlistRoutes.delete('/remove/:id', wishlistValidation.remove, removeFromWishlist);

export default wishlistRoutes;