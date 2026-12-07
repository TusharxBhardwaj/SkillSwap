import * as React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import type { UserRole } from '@skillswap/shared';
import { Skeleton } from '../design-system';
import { useAuthStore } from '../lib/auth';

export interface ProtectedRouteProps {
  children: React.ReactNode;
  roles?: UserRole[];
}

export function ProtectedRoute({ children, roles }: ProtectedRouteProps) {
  const { user, isBooting } = useAuthStore();
  const location = useLocation();

  if (isBooting) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (roles && !roles.includes(user.role)) {
    return <Navigate to="/403" replace />;
  }

  return <>{children}</>;
}
