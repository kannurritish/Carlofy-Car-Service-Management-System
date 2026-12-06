import React from 'react';
import { Navigate } from 'react-router-dom';
import { User, UserRole } from '../types';

export const getDashboardPath = (role?: UserRole | string): string => {
  switch (role) {
    case 'ADMIN':
      return '/admin';
    case 'MECHANIC':
      return '/mechanic';
    case 'CUSTOMER':
      return '/customer-portal';
    default:
      return '/login';
  }
};

interface ProtectedRouteProps {
  user: User | null;
  allowedRoles: UserRole[];
  children: React.ReactNode;
}

export const ProtectedRoute = ({ user, allowedRoles, children }: ProtectedRouteProps) => {
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (user.mustChangePassword && !window.location.pathname.endsWith('/change-password')) {
    return <Navigate to="/change-password" replace />;
  }
  if (!allowedRoles.includes(user.role)) {
    return <Navigate to={getDashboardPath(user.role)} replace />;
  }
  return <>{children}</>;
};
