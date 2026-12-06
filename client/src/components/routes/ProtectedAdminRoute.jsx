import { useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { verifyAdminSession } from '../../services/admin/adminDashboardApi.js';
import {
  ADMIN_TOKEN_KEY,
  CONSOLE_ROLES,
  ROLE_HOME,
  decodeJwtPayload
} from '../../services/admin/adminSession.js';
import { getStaffSummary } from '../../services/staff/staffApi.js';

const LOGIN_PATH = '/secure-admin-login';

function ProtectedAdminRoute({ allowedRoles = CONSOLE_ROLES }) {
  const location = useLocation();
  const token = localStorage.getItem(ADMIN_TOKEN_KEY);
  const [isChecking, setIsChecking] = useState(true);
  const [isAllowed, setIsAllowed] = useState(false);
  const payload = decodeJwtPayload(token);
  const role = payload?.role;
  const hasToken = Boolean(token);
  const hasValidPayload = Boolean(payload);
  const hasValidRole = ['admin', 'superadmin', 'inventory_manager', 'staff', 'delivery'].includes(role);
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
    // Delivery accounts have no access to /admin/status, so verify them via their own endpoint.
    (role === 'delivery' ? getStaffSummary() : verifyAdminSession())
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
  }, [hasLocalValidationError, token, role]);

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

  // Right account, wrong area → send them to their own home.
  if (!allowedRoles.includes(role)) {
    return <Navigate to={ROLE_HOME[role] || LOGIN_PATH} replace />;
  }

  return <Outlet />;
}

export default ProtectedAdminRoute;