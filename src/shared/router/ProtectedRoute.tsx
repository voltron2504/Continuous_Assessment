import React from 'react';
import { Navigate } from 'react-router-dom';
import { Role, User } from '../types/types';

interface ProtectedRouteProps {
  user: User | null;
  requiredRole: Role;
  children: React.ReactElement;
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ user, requiredRole, children }) => {
  if (!user) {
    return <Navigate to="/" replace />;
  }

  if (user.role !== requiredRole) {
    return <Navigate to="/" replace />;
  }

  return children;
};

export default ProtectedRoute;
