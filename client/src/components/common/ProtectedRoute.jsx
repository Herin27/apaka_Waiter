import { Navigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../store/useAuthStore';
import { getRoleHomePath } from '../../utils/formatters';
import { ALL_SCREENS, computeEffectiveScreens } from '../../utils/screenPermissions';

export default function ProtectedRoute({ allowedRoles, screenKey, children }) {
  const location = useLocation();
  const { isAuthenticated, user, hasHydrated } = useAuthStore();

  if (!hasHydrated) {
    return null;
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return <Navigate to={getRoleHomePath(user.role)} replace />;
  }

  if (screenKey && user.role !== 'superadmin') {
    const allowed = Array.isArray(user.allowedScreens) && user.allowedScreens.length > 0
      ? user.allowedScreens
      : computeEffectiveScreens({ user, restaurant: user.restaurant });

    if (!allowed.includes(screenKey)) {
      const fallbackScreen = ALL_SCREENS.find((s) => allowed.includes(s.key));
      const target = fallbackScreen ? fallbackScreen.path : '/login';
      return <Navigate to={target} replace />;
    }
  }

  return children;
}
