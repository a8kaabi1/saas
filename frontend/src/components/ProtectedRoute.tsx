import { Navigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useState, useEffect } from 'react';
import { API_URL } from '../utils/api';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredRoles?: string[];
}

export function ProtectedRoute({ children, requiredRoles }: ProtectedRouteProps) {
  const { isAuthenticated, isLoading, user, token } = useAuth();
  const location = useLocation();
  const [subscriptionStatus, setSubscriptionStatus] = useState<string | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  // Fetch subscription status to check for payment issues
  useEffect(() => {
    const fetchSubscriptionStatus = async () => {
      if (!token) return;

      try {
        const response = await fetch(`${API_URL}/api/subscriptions/current`, {
          headers: { 'Authorization': `Bearer ${token}` },
        });

        if (response.ok) {
          const data = await response.json();
          setSubscriptionStatus(data.subscription?.status || null);
        }
      } catch (error) {
        console.error('Failed to fetch subscription status:', error);
      }
    };

    fetchSubscriptionStatus();
  }, [token]);

  // Show loading state while checking authentication
  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-50">
        <div className="flex flex-col items-center gap-4">
          <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  // Redirect to login if not authenticated
  if (!isAuthenticated) {
    // Save the attempted URL for redirecting after login
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Check role-based access if requiredRoles are specified
  if (requiredRoles && user && !requiredRoles.includes(user.role)) {
    // Redirect to access denied page
    return <Navigate to="/access-denied" replace />;
  }

  return (
    <>
      {/* Global Payment Issue Banner */}
      {subscriptionStatus === 'past_due' && !bannerDismissed && location.pathname !== '/settings/billing' && (
        <div className="bg-orange-500 text-white px-4 py-3">
          <div className="max-w-7xl mx-auto flex items-center justify-between">
            <div className="flex items-center gap-3">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <span className="text-sm font-medium">
                Payment issue detected. Please update your payment method to avoid service interruption.
              </span>
            </div>
            <div className="flex items-center gap-4">
              <Link
                to="/settings/billing"
                className="text-sm font-semibold bg-white text-orange-600 px-4 py-1.5 rounded-md hover:bg-orange-50 transition-colors"
              >
                Update Payment
              </Link>
              <button
                onClick={() => setBannerDismissed(true)}
                className="text-white/80 hover:text-white"
                aria-label="Dismiss"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      )}
      {children}
    </>
  );
}

export default ProtectedRoute;
