import { useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { verifyAdminSession } from '../../services/admin/adminDashboardApi.js';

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
  const [isChecking, setIsChecking] = useState(true);
  const [isAllowed, setIsAllowed] = useState(false);
  const payload = decodeJwtPayload(token);
  const role = payload?.role;
  const hasToken = Boolean(token);
  const hasValidPayload = Boolean(payload);
  const hasValidRole = ['admin', 'superadmin'].includes(role);
  const isExpired = typeof payload?.exp === 'number' && Date.now() / 1000 >= payload.exp;
  const hasLocalValidationError = !hasToken || !hasValidPayload || !hasValidRole || isExpired;

  useEffect(() => {
    let mounted = true;

    if (hasLocalValidationError) {
      localStorage.removeItem(ADMIN_TOKEN_KEY);
      setIsAllowed(false);
      setIsChecking(false);
      return () => {
        mounted = false;
      };
    }

    setIsChecking(true);
    verifyAdminSession()
      .then(() => {
        if (!mounted) return;
        setIsAllowed(true);
      })
      .catch(() => {
        if (!mounted) return;
        localStorage.removeItem(ADMIN_TOKEN_KEY);
        setIsAllowed(false);
      })
      .finally(() => {
        if (!mounted) return;
        setIsChecking(false);
      });

    return () => {
      mounted = false;
    };
  }, [hasLocalValidationError, token]);

  if (isChecking) {
    return (
      <div className="rounded-[24px] border border-white/80 bg-white/90 p-6 text-sm text-stone-600 shadow-premium">
        Verifying admin session…
      </div>
    );
  }

  if (hasLocalValidationError) {
    return <Navigate to={LOGIN_PATH} replace state={{ from: location }} />;
  }

  if (!isAllowed) {
    return <Navigate to={LOGIN_PATH} replace state={{ from: location }} />;
  }

  return <Outlet />;
}

export default ProtectedAdminRoute;