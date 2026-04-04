// This file is superseded by pages/customer/Login.jsx which is used by PublicRoutes.
// Kept as a redirect safety net in case it is ever accidentally routed to.
import { Navigate } from 'react-router-dom';

export default function LoginPage() {
  return <Navigate to="/login" replace />;
}

