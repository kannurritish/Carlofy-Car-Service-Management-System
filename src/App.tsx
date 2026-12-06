import { useState, useEffect, lazy, Suspense, Component } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { User } from './types';
import { ProtectedRoute, getDashboardPath } from './components/ProtectedRoute';
import { LoginPage } from './pages/LoginPage';

class AppErrorBoundary extends Component {
  declare state: { error: Error | null };
  declare props: { children: any };

  constructor(props: { children: any }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6">
          <div className="glass-card max-w-md w-full p-8 text-center space-y-4">
            <h2 className="text-lg font-black text-rose-400 uppercase">Application Error</h2>
            <p className="text-xs text-slate-300 break-words">{this.state.error.message}</p>
            <button
              type="button"
              onClick={() => {
                localStorage.removeItem('user');
                localStorage.removeItem('token');
                window.location.href = `${import.meta.env.BASE_URL}login`;
              }}
              className="btn-primary px-5 py-2.5 text-xs font-black uppercase"
            >
              Reset Session &amp; Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const parseStoredUser = (): User | null => {
  try {
    const saved = localStorage.getItem('user');
    if (!saved || saved === 'undefined' || saved === 'null') return null;
    const parsed = JSON.parse(saved);
    if (!parsed || typeof parsed !== 'object' || !parsed.role) {
      localStorage.removeItem('user');
      return null;
    }
    return parsed as User;
  } catch {
    localStorage.removeItem('user');
    return null;
  }
};

// Lazy load pages (LoginPage imported eagerly so /login never stalls on chunk load)
const RegisterPage = lazy(() => import('./pages/RegisterPage').then(m => ({ default: m.RegisterPage })));
const CustomerPortal = lazy(() => import('./pages/CustomerPortal').then(m => ({ default: m.CustomerPortal })));
const CustomerPaymentPage = lazy(() => import('./pages/CustomerPaymentPage').then(m => ({ default: m.CustomerPaymentPage })));
const MechanicDashboard = lazy(() => import('./pages/MechanicDashboard').then(m => ({ default: m.MechanicDashboard })));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard').then(m => ({ default: m.AdminDashboard })));
const RoleSelectionPage = lazy(() => import('./pages/RoleSelectionPage').then(m => ({ default: m.RoleSelectionPage })));
const LandingPage = lazy(() => import('./pages/LandingPage').then(m => ({ default: m.LandingPage })));
const AboutPage = lazy(() => import('./pages/AboutPage').then(m => ({ default: m.AboutPage })));
const ServicesPage = lazy(() => import('./pages/ServicesPage').then(m => ({ default: m.ServicesPage })));
const ContactPage = lazy(() => import('./pages/ContactPage').then(m => ({ default: m.ContactPage })));
const PrivacyPolicyPage = lazy(() => import('./pages/PrivacyPolicyPage').then(m => ({ default: m.PrivacyPolicyPage })));
const TermsConditionsPage = lazy(() => import('./pages/TermsConditionsPage').then(m => ({ default: m.TermsConditionsPage })));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage').then(m => ({ default: m.ForgotPasswordPage })));
const ChangePasswordPage = lazy(() => import('./pages/ChangePasswordPage').then(m => ({ default: m.ChangePasswordPage })));

export default function App() {
  const [user, setUser] = useState<User | null>(parseStoredUser);

  const [selectedRole, setSelectedRole] = useState<'ADMIN' | 'CUSTOMER' | null>(null);

  const handleLogout = () => {
    setUser(null);
    setSelectedRole(null);
    localStorage.removeItem('user');
    localStorage.removeItem('token');
  };

  useEffect(() => {
    const handleStorage = () => {
      setUser(parseStoredUser());
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const hasValidRole = Boolean(user && ['ADMIN', 'MECHANIC', 'CUSTOMER'].includes(user.role));

  return (
    <AppErrorBoundary>
      <Router basename={import.meta.env.BASE_URL}>
        <div className="min-h-screen bg-transparent text-slate-100 font-sans selection:bg-accent/30">
          <main>
            <Suspense fallback={
              <div className="min-h-screen flex items-center justify-center">
                <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin" />
              </div>
            }>
              <Routes>
                {/* Landing Page */}
                <Route path="/" element={
                  hasValidRole ? <Navigate to={user!.mustChangePassword ? '/change-password' : getDashboardPath(user!.role)} replace /> : <LandingPage />
                } />

                {/* Role Selection (Customer & Admin only) */}
                <Route path="/role-selection" element={
                  hasValidRole ? <Navigate to={user!.mustChangePassword ? '/change-password' : getDashboardPath(user!.role)} replace /> : (
                    <RoleSelectionPage onSelectRole={(role) => setSelectedRole(role)} />
                  )
                } />

                {/* Login (redirects to Customer, Mechanic, or Admin dashboard by role) */}
                <Route path="/login" element={
                  hasValidRole ? <Navigate to={user!.mustChangePassword ? '/change-password' : getDashboardPath(user!.role)} replace /> : (
                    <LoginPage role={selectedRole || undefined} />
                  )
                } />

                {/* Hidden staff login route (not linked from any public page) */}
                <Route path="/staff/login" element={
                  hasValidRole ? <Navigate to={user!.mustChangePassword ? '/change-password' : getDashboardPath(user!.role)} replace /> : (
                    <LoginPage isStaffLogin />
                  )
                } />

                {/* Customer-only Public Registration */}
                <Route path="/register" element={
                  hasValidRole ? <Navigate to={user!.mustChangePassword ? '/change-password' : getDashboardPath(user!.role)} replace /> : <RegisterPage />
                } />

              {/* Forgot Password */}
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />

              {/* Forced Change Password */}
              <Route path="/change-password" element={
                user ? (
                  user.mustChangePassword ? (
                    <ChangePasswordPage user={user} onUpdated={(u) => setUser(u)} onLogout={handleLogout} />
                  ) : (
                    <Navigate to={getDashboardPath(user.role)} replace />
                  )
                ) : (
                  <Navigate to="/login" replace />
                )
              } />

              {/* Static Pages */}
              <Route path="/about" element={<AboutPage />} />
              <Route path="/services" element={<ServicesPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/privacy" element={<PrivacyPolicyPage />} />
              <Route path="/terms" element={<TermsConditionsPage />} />

              {/* Role-Protected Dashboards */}
              <Route path="/customer-portal" element={
                <ProtectedRoute user={user} allowedRoles={['CUSTOMER']}>
                  {user && <CustomerPortal user={user} onLogout={handleLogout} />}
                </ProtectedRoute>
              } />

              <Route path="/customer/requests/:id/pay" element={
                <ProtectedRoute user={user} allowedRoles={['CUSTOMER']}>
                  <CustomerPaymentPage />
                </ProtectedRoute>
              } />

              <Route path="/customer/sos-requests/:id/pay" element={
                <ProtectedRoute user={user} allowedRoles={['CUSTOMER']}>
                  <CustomerPaymentPage mode="sos" />
                </ProtectedRoute>
              } />

              <Route path="/mechanic" element={
                <ProtectedRoute user={user} allowedRoles={['MECHANIC']}>
                  {user && <MechanicDashboard user={user} onLogout={handleLogout} />}
                </ProtectedRoute>
              } />

              <Route path="/admin" element={
                <ProtectedRoute user={user} allowedRoles={['ADMIN']}>
                  <AdminDashboard onLogout={handleLogout} />
                </ProtectedRoute>
              } />

              {/* Catch-all */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </main>
      </div>
      </Router>
    </AppErrorBoundary>
  );
}
