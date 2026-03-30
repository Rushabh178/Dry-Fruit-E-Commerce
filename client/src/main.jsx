import React from 'react';
import ReactDOM from 'react-dom/client';
import { Toaster } from 'react-hot-toast';
import { BrowserRouter } from 'react-router-dom';
import App from './app/App.jsx';
import ErrorBoundary from './components/ui/ErrorBoundary.jsx';
import { AuthProvider } from './contexts/AuthContext.jsx';
import { CartProvider } from './contexts/CartContext.jsx';
import { WishlistProvider } from './contexts/WishlistContext.jsx';
import './styles/globals.css';

function AppRoot() {
  if (import.meta.env.DEV) {
    return <App />;
  }

  return (
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AuthProvider>
      <CartProvider>
        <WishlistProvider>
          <BrowserRouter
            future={{
              v7_startTransition: true,
              v7_relativeSplatPath: true
            }}
          >
            <AppRoot />
          </BrowserRouter>
          <Toaster
            position="top-right"
            toastOptions={{
              style: {
                borderRadius: '14px',
                border: '1px solid rgba(113, 72, 31, 0.2)',
                background: '#fff9ef',
                color: '#38220f'
              },
              duration: 3500,
              success: {
                iconTheme: { primary: '#5a7a47', secondary: '#fff' }
              },
              error: {
                duration: 5000,
                iconTheme: { primary: '#c0392b', secondary: '#fff' }
              }
            }}
          />
        </WishlistProvider>
      </CartProvider>
    </AuthProvider>
  </React.StrictMode>
);
