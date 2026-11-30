import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Spinner from '../components/ui/Spinner';

// PROTECTED ROUTE: login nahi to /login par bhejo. (Asli security backend ke JWT me hai; ye sirf UI guard hai.)
export function ProtectedRoute({ children }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <Spinner text="Checking login..." />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}

// ROLE GUARD: nested route ka parent. Galat role ho to uske apne dashboard par bhej do.
export function RoleGuard({ role }) {
  const { user } = useAuth();
  if (user.role !== role) return <Navigate to={`/app/${user.role}`} replace />;
  return <Outlet />;
}

export function RoleRedirect() {
  const { user } = useAuth();
  return <Navigate to={`/app/${user.role}`} replace />;
}
