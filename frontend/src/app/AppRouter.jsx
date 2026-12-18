import React, { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import HomePage from '../HomePage.jsx';
import ProtectedRoute from './guards/ProtectedRoute.jsx';

const LoginPage = lazy(() => import('../features/auth/pages/LoginPage.jsx'));
const RegisterPage = lazy(() => import('../features/auth/pages/RegisterPage.jsx'));
const ForgotPasswordPage = lazy(() => import('../features/auth/pages/ForgotPasswordPage.jsx'));
const ResetPasswordPage = lazy(() => import('../features/auth/pages/ResetPasswordPage.jsx'));
const VerifyEmailPage = lazy(() => import('../features/auth/pages/VerifyEmailPage.jsx'));

export default function AppRouter() {
  return (
    <Suspense fallback={
      <div className="app-route-loading" role="status" aria-label="Loading PropertyConnect">
        <span className="loading-dots" aria-hidden="true"><i /><i /><i /></span>
      </div>
    }>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/auth/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/auth/reset-password" element={<ResetPasswordPage />} />
        <Route path="/auth/verify-email" element={<VerifyEmailPage />} />
        <Route path="/user/dashboard" element={<ProtectedRoute roles={['seeker']} target="/user/dashboard.html" />} />
        <Route path="/landlord/dashboard" element={<ProtectedRoute roles={['landlord']} target="/landlord/dashboard.html" />} />
        <Route path="/admin/dashboard" element={<ProtectedRoute roles={['admin']} target="/admin/dashboard.html" />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
