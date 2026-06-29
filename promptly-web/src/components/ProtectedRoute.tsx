/**
 * Guard component for authenticated routes.
 */

import type { ReactNode } from 'react';
import { useAuthContext } from '../lib/auth';

interface ProtectedRouteProps {
  children: ReactNode;
  onUnauthed: () => void;
}

export default function ProtectedRoute({ children, onUnauthed }: ProtectedRouteProps) {
  const { isLoading, isAuthenticated } = useAuthContext();

  if (isLoading) {
    return <div className="p-8 text-brand-gray">Restoring session...</div>;
  }

  if (!isAuthenticated) {
    onUnauthed();
    return <div className="p-8 text-brand-gray">Redirecting to login...</div>;
  }

  return <>{children}</>;
}
