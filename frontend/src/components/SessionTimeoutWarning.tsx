import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

// Warning shows 2 minutes before session expires
const WARNING_BEFORE_TIMEOUT_MS = 2 * 60 * 1000;
// Check session status every 30 seconds
const CHECK_INTERVAL_MS = 30 * 1000;

interface SessionTimeoutWarningProps {
  onTimeout?: () => void;
}

export function SessionTimeoutWarning({ onTimeout }: SessionTimeoutWarningProps) {
  const { isAuthenticated, token, logout } = useAuth();
  const [showWarning, setShowWarning] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState<number>(0);

  // Parse JWT to get expiration time
  const getTokenExpiration = useCallback((): number | null => {
    if (!token) return null;
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      return payload.exp * 1000; // Convert to milliseconds
    } catch {
      return null;
    }
  }, [token]);

  // Reset activity on user interaction
  const resetActivity = useCallback(() => {
    setShowWarning(false);
  }, []);

  // Extend session by refreshing token
  const extendSession = useCallback(async () => {
    try {
      const response = await fetch(`${API_URL}/api/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      });

      if (response.ok) {
        const data = await response.json();
        localStorage.setItem('accessToken', data.accessToken);
        // Force page refresh to update token in context
        window.location.reload();
      } else {
        await logout();
      }
    } catch (error) {
      console.error('Failed to extend session:', error);
      await logout();
    }
    setShowWarning(false);
  }, [logout]);

  // Handle session timeout
  const handleTimeout = useCallback(async () => {
    setShowWarning(false);
    if (onTimeout) {
      onTimeout();
    }
    await logout();
  }, [logout, onTimeout]);

  // Track user activity
  useEffect(() => {
    if (!isAuthenticated) return;

    const events = ['mousedown', 'keydown', 'touchstart', 'scroll'];
    events.forEach(event => {
      window.addEventListener(event, resetActivity);
    });

    return () => {
      events.forEach(event => {
        window.removeEventListener(event, resetActivity);
      });
    };
  }, [isAuthenticated, resetActivity]);

  // Check session status periodically
  useEffect(() => {
    if (!isAuthenticated || !token) return;

    const checkSession = () => {
      const expiration = getTokenExpiration();
      if (!expiration) return;

      const now = Date.now();
      const timeUntilExpiry = expiration - now;

      if (timeUntilExpiry <= 0) {
        // Session has expired
        handleTimeout();
      } else if (timeUntilExpiry <= WARNING_BEFORE_TIMEOUT_MS) {
        // Show warning
        setShowWarning(true);
        setTimeRemaining(Math.ceil(timeUntilExpiry / 1000));
      }
    };

    // Check immediately
    checkSession();

    // Check periodically
    const interval = setInterval(checkSession, CHECK_INTERVAL_MS);

    return () => clearInterval(interval);
  }, [isAuthenticated, token, getTokenExpiration, handleTimeout]);

  // Update countdown timer
  useEffect(() => {
    if (!showWarning) return;

    const countdown = setInterval(() => {
      setTimeRemaining(prev => {
        if (prev <= 1) {
          clearInterval(countdown);
          handleTimeout();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(countdown);
  }, [showWarning, handleTimeout]);

  if (!showWarning) return null;

  const minutes = Math.floor(timeRemaining / 60);
  const seconds = timeRemaining % 60;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
      <div className="bg-white rounded-lg shadow-xl p-6 max-w-md w-full mx-4" role="alertdialog" aria-labelledby="session-warning-title">
        <div className="flex items-center mb-4">
          <div className="flex-shrink-0">
            <svg className="h-6 w-6 text-yellow-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <h3 id="session-warning-title" className="ml-3 text-lg font-medium text-gray-900">
            Session About to Expire
          </h3>
        </div>

        <p className="text-sm text-gray-600 mb-4">
          Your session will expire in{' '}
          <span className="font-semibold text-red-600">
            {minutes > 0 ? `${minutes}m ` : ''}{seconds}s
          </span>.
          Would you like to extend your session?
        </p>

        <div className="flex justify-end space-x-3">
          <button
            onClick={handleTimeout}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
          >
            Logout
          </button>
          <button
            onClick={extendSession}
            className="px-4 py-2 text-sm font-medium text-white bg-primary hover:bg-primary-hover rounded-lg transition-colors"
          >
            Extend Session
          </button>
        </div>
      </div>
    </div>
  );
}

export default SessionTimeoutWarning;
