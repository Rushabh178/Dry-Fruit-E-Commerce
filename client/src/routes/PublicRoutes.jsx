import { lazy } from 'react';
import { Navigate } from 'react-router-dom';
import ProtectedCustomerRoute from '../components/routes/ProtectedCustomerRoute.jsx';
import AccountLayout from '../layouts/AccountLayout.jsx';
import MainLayout from '../layouts/MainLayout.jsx';

const AccountAddressesPage = lazy(() => import('../pages/account/AccountAddressesPage.jsx'));
const AccountCouponsPage = lazy(() => import('../pages/account/AccountCouponsPage.jsx'));
const AccountHomePage = lazy(() => import('../pages/account/AccountHomePage.jsx'));
const AccountProfilePage = lazy(() => import('../pages/account/AccountProfilePage.jsx'));
const CartPage         = lazy(() => import('../pages/customer/Cart.jsx'));
const CheckoutPage     = lazy(() => import('../pages/customer/Checkout.jsx'));
const ForgotPasswordPage = lazy(() => import('../pages/customer/ForgotPassword.jsx'));
const HomePage         = lazy(() => import('../pages/customer/Home.jsx'));
const LoginPage        = lazy(() => import('../pages/customer/Login.jsx'));
const NotFoundPage     = lazy(() => import('../pages/NotFoundPage.jsx'));
const OrdersPage       = lazy(() => import('../pages/customer/Orders.jsx'));
const PaymentFailure   = lazy(() => import('../pages/customer/PaymentFailure.jsx'));
const PaymentSuccess   = lazy(() => import('../pages/customer/PaymentSuccess.jsx'));
const OrderTrackingPage = lazy(() => import('../pages/OrderTrackingPage.jsx'));
const ProductPage      = lazy(() => import('../pages/customer/ProductDetails.jsx'));
const RegisterPage     = lazy(() => import('../pages/customer/Register.jsx'));
const ShopPage         = lazy(() => import('../pages/ShopPage.jsx'));
const WishlistPage     = lazy(() => import('../pages/customer/Wishlist.jsx'));

export function createPublicRoutes(wrap) {
  return [
    {
      element: <MainLayout />,
      children: [
        { index: true, element: wrap(<HomePage />) },
        { path: 'products', element: wrap(<ShopPage />) },
        { path: 'product/:id', element: wrap(<ProductPage />) },
        { path: 'products/:productSlug', element: wrap(<ProductPage />) },
        { path: 'orders', element: wrap(<OrdersPage />) },
        { path: 'orders/:orderId/tracking', element: wrap(<OrderTrackingPage />) },
        { path: 'cart', element: wrap(<CartPage />) },
        { path: 'wishlist', element: wrap(<WishlistPage />) },
        { path: 'checkout', element: wrap(<CheckoutPage />) },
        { path: 'payment/success', element: wrap(<PaymentSuccess />) },
        { path: 'payment/failure', element: wrap(<PaymentFailure />) },
        {
          element: <ProtectedCustomerRoute />,
          children: [
            {
              path: 'account',
              element: wrap(<AccountLayout />),
              children: [
                { index: true, element: wrap(<AccountHomePage />) },
                { path: 'orders', element: wrap(<OrdersPage />) },
                { path: 'addresses', element: wrap(<AccountAddressesPage />) },
                { path: 'wishlist', element: wrap(<WishlistPage />) },
                { path: 'profile', element: wrap(<AccountProfilePage />) },
                { path: 'coupons', element: wrap(<AccountCouponsPage />) }
              ]
            }
          ]
        }
      ]
    },
    { path: 'login', element: wrap(<LoginPage />) },
    { path: 'forgot-password', element: wrap(<ForgotPasswordPage />) },
    { path: 'register', element: wrap(<RegisterPage />) },
    { path: 'home', element: <Navigate to="/" replace /> },
    { path: '*', element: wrap(<NotFoundPage />) }
  ];
}
