import { Navigate } from 'react-router-dom';
import { getSession, homeFor } from '../services/auth';

// UI-level guard only. The real security check happens on the backend.
// role = one allowed role, roles = a list of allowed roles.
export default function ProtectedRoute({ role, roles, children }) {
  const session = getSession();
  const allowed = roles || (role ? [role] : null);
  if (!session) return <Navigate to="/login" replace />;
  if (allowed && !allowed.includes(session.role)) return <Navigate to={homeFor(session.role)} replace />;
  return children;
}
