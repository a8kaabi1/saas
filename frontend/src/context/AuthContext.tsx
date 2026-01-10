import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

interface User {
  id: string;
  email: string;
  fullName: string;
  role: 'org_admin' | 'audit_manager' | 'contributor' | 'risk_vendor_manager' | 'viewer';
  organizationId: string;
  organizationName: string;
  avatarUrl?: string;
  onboardingCompleted?: boolean;
}

interface ImpersonationInfo {
  isImpersonating: boolean;
  adminId: string;
  adminName: string;
  adminEmail: string;
  expiresAt: string;
  impersonatedUserId: string;
  impersonatedUserEmail: string;
  organizationId: string;
  organizationName: string;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  impersonation: ImpersonationInfo | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  register: (data: RegisterData) => Promise<void>;
  refreshUser: () => Promise<void>;
  endImpersonation: () => void;
}

interface RegisterData {
  email: string;
  password: string;
  fullName: string;
  organizationName: string;
  industry?: string;
  country?: string;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('accessToken'));
  const [isLoading, setIsLoading] = useState(true);
  const [impersonation, setImpersonation] = useState<ImpersonationInfo | null>(() => {
    const stored = localStorage.getItem('impersonation');
    return stored ? JSON.parse(stored) : null;
  });
  const navigate = useNavigate();

  // Check if user is authenticated on initial load
  useEffect(() => {
    checkAuth();
  }, []);

  const checkAuth = async () => {
    try {
      const storedToken = localStorage.getItem('accessToken');
      if (!storedToken) {
        setIsLoading(false);
        return;
      }

      const response = await fetch(`${API_URL}/api/auth/me`, {
        headers: {
          'Authorization': `Bearer ${storedToken}`,
        },
        credentials: 'include',
      });

      if (response.ok) {
        const data = await response.json();
        setToken(storedToken);
        setUser(data.user);
      } else {
        // Token is invalid, try to refresh
        await refreshToken();
      }
    } catch (error) {
      console.error('Auth check failed:', error);
      localStorage.removeItem('accessToken');
      setToken(null);
    } finally {
      setIsLoading(false);
    }
  };

  const refreshToken = async () => {
    try {
      const response = await fetch(`${API_URL}/api/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      });

      if (response.ok) {
        const data = await response.json();
        localStorage.setItem('accessToken', data.accessToken);
        setToken(data.accessToken);
        setUser(data.user);
      } else {
        localStorage.removeItem('accessToken');
        setToken(null);
        setUser(null);
      }
    } catch (error) {
      console.error('Token refresh failed:', error);
      localStorage.removeItem('accessToken');
      setToken(null);
      setUser(null);
    }
  };

  const login = async (email: string, password: string) => {
    const response = await fetch(`${API_URL}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password }),
      credentials: 'include',
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || 'Login failed');
    }

    const data = await response.json();
    localStorage.setItem('accessToken', data.accessToken);
    setToken(data.accessToken);
    setUser(data.user);
  };

  const logout = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      await fetch(`${API_URL}/api/auth/logout`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
        credentials: 'include',
      });
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      localStorage.removeItem('accessToken');
      setToken(null);
      setUser(null);
      navigate('/login');
    }
  };

  const register = async (data: RegisterData) => {
    const response = await fetch(`${API_URL}/api/auth/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
      credentials: 'include',
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || 'Registration failed');
    }

    const result = await response.json();
    localStorage.setItem('accessToken', result.accessToken);
    setToken(result.accessToken);
    setUser(result.user);
  };

  const refreshUser = async () => {
    await checkAuth();
  };

  const endImpersonation = () => {
    // Clear impersonation data and token
    localStorage.removeItem('accessToken');
    localStorage.removeItem('impersonation');
    setToken(null);
    setUser(null);
    setImpersonation(null);
    // Redirect to platform admin
    window.location.href = '/platform-admin';
  };

  // Check impersonation expiry
  useEffect(() => {
    if (impersonation) {
      const expiresAt = new Date(impersonation.expiresAt).getTime();
      const now = Date.now();
      const timeUntilExpiry = expiresAt - now;

      if (timeUntilExpiry <= 0) {
        // Already expired
        endImpersonation();
      } else {
        // Set up timer to end impersonation when it expires
        const timer = setTimeout(() => {
          alert('Your impersonation session has expired. You will be redirected to the Platform Admin.');
          endImpersonation();
        }, timeUntilExpiry);

        return () => clearTimeout(timer);
      }
    }
  }, [impersonation]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        isAuthenticated: !!user,
        impersonation,
        login,
        logout,
        register,
        refreshUser,
        endImpersonation,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
