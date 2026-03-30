import { Navigate, Outlet, useLocation } from 'react-router-dom';

const ADMIN_TOKEN_KEY = 'admin_access_token';
const LOGIN_PATH = '/secure-admin-login';

function decodeJwtPayload(token) {
  if (!token || typeof token !== 'string') {
    return null;
  }

  const tokenParts = token.split('.');
  if (tokenParts.length < 2) {
    return null;
  }

  try {
    const base64 = tokenParts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const decoded = atob(padded);
    return JSON.parse(decoded);
  } catch (_error) {
    return null;
  }
}

function ProtectedAdminRoute() {
  const location = useLocation();
  const token = localStorage.getItem(ADMIN_TOKEN_KEY);

  if (!token) {
    return <Navigate to={LOGIN_PATH} replace state={{ from: location }} />;
  }

  const payload = decodeJwtPayload(token);
  const role = payload?.role;

  if (!['admin', 'superadmin'].includes(role)) {
    return <Navigate to={LOGIN_PATH} replace state={{ from: location }} />;
  }

  return <Outlet />;
}

export default ProtectedAdminRoute;