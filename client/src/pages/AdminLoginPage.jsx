// This file is superseded by pages/admin/AdminLogin.jsx which is used by AdminRoutes.
// Kept as a redirect safety net in case it is ever accidentally routed to.
import { Navigate } from 'react-router-dom';

export default function AdminLoginPage() {
  return <Navigate to="/secure-admin-login" replace />;
}
