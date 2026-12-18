import React, { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../features/auth/context/AuthContext.jsx';

export default function ProtectedRoute({ roles, target }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  useEffect(() => {
    if (!isLoading && user && roles.includes(user.role)) {
      window.location.replace(target);
    }
  }, [isLoading, user, roles, target]);

  if (isLoading) {
    return (
      <div className="app-route-loading" role="status" aria-label="Restoring your session">
        <span className="loading-dots" aria-hidden="true"><i /><i /><i /></span>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace state={{ redirect: location.pathname + location.search }} />;
  if (!roles.includes(user.role)) return <Navigate to="/" replace />;
  return (
    <div className="app-route-loading" role="status" aria-label="Opening your dashboard">
      <span className="loading-dots" aria-hidden="true"><i /><i /><i /></span>
    </div>
  );
}
