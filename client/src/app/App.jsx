import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import AppRoutes from '../routes/AppRoutes.jsx';

const routeMeta = {
  '/': {
    title: 'NutriGold | Premium Dry Fruits',
    description: 'Shop premium organic dry fruits with a luxurious and seamless online experience.'
  },
  '/products': {
    title: 'Shop | NutriGold',
    description: 'Explore almonds, cashews, pistachios, walnuts, raisins and dates.'
  },
  '/orders': {
    title: 'My Orders | NutriGold',
    description: 'Track your order history and delivery updates.'
  },
  '/cart': {
    title: 'Cart | NutriGold',
    description: 'Review your selected premium dry fruit products and proceed to checkout.'
  },
  '/checkout': {
    title: 'Checkout | NutriGold',
    description: 'Secure Razorpay checkout for premium dry fruit orders.'
  },
  '/wishlist': {
    title: 'Wishlist | NutriGold',
    description: 'Save your favorite premium dry fruit products for later.'
  },
  '/secure-admin-login': {
    title: 'Admin Login | NutriGold',
    description: 'Secure admin authentication for NutriGold operations.'
  },
  '/forgot-password': {
    title: 'Forgot Password | NutriGold',
    description: 'Recover your NutriGold account access securely.'
  },
  '/admin/dashboard': {
    title: 'Admin Dashboard | NutriGold',
    description: 'Manage products, orders, users, and analytics from the admin dashboard.'
  },
  '/admin/orders': {
    title: 'Admin Orders | NutriGold',
    description: 'Monitor and manage customer orders in the admin panel.'
  },
  '/admin/products': {
    title: 'Admin Products | NutriGold',
    description: 'Manage product catalog and inventory from the admin panel.'
  },
  '/admin/customers': {
    title: 'Admin Customers | NutriGold',
    description: 'Manage customers, segments, and account status from the admin panel.'
  }
  ,
  '/payment/success': {
    title: 'Order Confirmed | NutriGold',
    description: 'Your NutriGold order has been confirmed. Thank you for shopping with us!'
  },
  '/payment/failure': {
    title: 'Payment Failed | NutriGold',
    description: 'Something went wrong with your payment. Please try again or contact support.'
  }
};

function App() {
  const location = useLocation();

  useEffect(() => {
    const active = routeMeta[location.pathname] || {
      title: 'NutriGold',
      description: 'Premium dry fruits shopping experience.'
    };

    document.title = active.title;

    const descriptionTag = document.querySelector('meta[name="description"]');
    if (descriptionTag) {
      descriptionTag.setAttribute('content', active.description);

        // Keep canonical and og:url in sync with the current page
        const canonical = document.querySelector('link[rel="canonical"]');
        if (canonical) {
          canonical.setAttribute('href', window.location.origin + location.pathname);
        }

        const ogUrl = document.querySelector('meta[property="og:url"]');
        if (ogUrl) {
          ogUrl.setAttribute('content', window.location.origin + location.pathname);
        }
    }
  }, [location.pathname]);

  return <AppRoutes />;
}

export default App;
