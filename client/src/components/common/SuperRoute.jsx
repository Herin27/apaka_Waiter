import { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useSuperAuthStore } from '../../store/useSuperAuthStore';
import { Spinner } from '../ui';

export default function SuperRoute({ children, allowedSuperRoles }) {
  const location = useLocation();
  const { superUser, loading, fetchSuperMe } = useSuperAuthStore();

  useEffect(() => {
    if (!superUser && loading) {
      fetchSuperMe();
    }
  }, [superUser, loading, fetchSuperMe]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg-primary">
        <Spinner label="Verifying HeryxStudio session..." />
      </div>
    );
  }

  if (!superUser || superUser.role !== 'superadmin') {
    return <Navigate to="/super/login" state={{ from: location }} replace />;
  }

  const effectiveRole = superUser.superRole || 'OWNER';
  if (allowedSuperRoles && !allowedSuperRoles.includes(effectiveRole)) {
    return <Navigate to="/dashboard/super" replace />;
  }

  return children;
}
