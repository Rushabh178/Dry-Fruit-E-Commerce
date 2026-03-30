import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';

function ProtectedCustomerRoute() {
  const location = useLocation();
  const { isAuthReady, isAuthenticated } = useAuth();

  if (!isAuthReady) {
    return (
      <div className="rounded-[24px] border border-white/80 bg-white/90 p-6 text-sm text-stone-600 shadow-premium">
        Loading your account…
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}

export default ProtectedCustomerRoute;
