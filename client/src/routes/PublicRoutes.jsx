import { lazy } from 'react';
import { Navigate, Route } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout.jsx';

const CartPage         = lazy(() => import('../pages/customer/Cart.jsx'));
const CheckoutPage     = lazy(() => import('../pages/customer/Checkout.jsx'));
const HomePage         = lazy(() => import('../pages/customer/Home.jsx'));
const LoginPage        = lazy(() => import('../pages/customer/Login.jsx'));
const NotFoundPage     = lazy(() => import('../pages/NotFoundPage.jsx'));
const OrdersPage       = lazy(() => import('../pages/customer/Orders.jsx'));
const PaymentFailure   = lazy(() => import('../pages/customer/PaymentFailure.jsx'));
const PaymentSuccess   = lazy(() => import('../pages/customer/PaymentSuccess.jsx'));
const ProductPage      = lazy(() => import('../pages/customer/ProductDetails.jsx'));
const RegisterPage     = lazy(() => import('../pages/customer/Register.jsx'));
const ShopPage         = lazy(() => import('../pages/ShopPage.jsx'));

function PublicRoutes({ wrap }) {
  return (
    <>
      <Route element={<MainLayout />}>
        <Route index element={wrap(<HomePage />)} />
        <Route path="products" element={wrap(<ShopPage />)} />
        <Route path="products/:productSlug" element={wrap(<ProductPage />)} />
        <Route path="orders" element={wrap(<OrdersPage />)} />
        <Route path="cart" element={wrap(<CartPage />)} />
        <Route path="checkout" element={wrap(<CheckoutPage />)} />
        <Route path="payment/success" element={wrap(<PaymentSuccess />)} />
        <Route path="payment/failure" element={wrap(<PaymentFailure />)} />
      </Route>
      <Route path="login" element={wrap(<LoginPage />)} />
      <Route path="register" element={wrap(<RegisterPage />)} />
      <Route path="home" element={<Navigate to="/" replace />} />
      <Route path="*" element={wrap(<NotFoundPage />)} />
    </>
  );
}

export default PublicRoutes;
