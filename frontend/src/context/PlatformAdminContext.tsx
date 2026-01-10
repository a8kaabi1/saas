import { createContext, useContext, useState, useEffect, ReactNode } from 'react';

interface PlatformAdmin {
  id: string;
  email: string;
  fullName: string;
  isPlatformAdmin: true;
}

interface PlatformAdminContextType {
  admin: PlatformAdmin | null;
  token: string | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  isLoading: boolean;
}

const PlatformAdminContext = createContext<PlatformAdminContextType | undefined>(undefined);

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';
const STORAGE_KEY = 'platform_admin_token';

export function PlatformAdminProvider({ children }: { children: ReactNode }) {
  const [admin, setAdmin] = useState<PlatformAdmin | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const storedToken = localStorage.getItem(STORAGE_KEY);
    if (storedToken) {
      setToken(storedToken);
      fetchAdminInfo(storedToken);
    } else {
      setIsLoading(false);
    }
  }, []);

  const fetchAdminInfo = async (authToken: string) => {
    try {
      const response = await fetch(`${API_URL}/api/platform-admin/me`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (response.ok) {
        const data = await response.json();
        setAdmin(data);
      } else {
        localStorage.removeItem(STORAGE_KEY);
        setToken(null);
      }
    } catch (error) {
      console.error('Failed to fetch admin info:', error);
      localStorage.removeItem(STORAGE_KEY);
      setToken(null);
    } finally {
      setIsLoading(false);
    }
  };

  const login = async (email: string, password: string) => {
    const response = await fetch(`${API_URL}/api/platform-admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || 'Login failed');
    }

    const data = await response.json();
    localStorage.setItem(STORAGE_KEY, data.token);
    setToken(data.token);
    setAdmin(data.admin);
  };

  const logout = () => {
    localStorage.removeItem(STORAGE_KEY);
    setToken(null);
    setAdmin(null);
  };

  return (
    <PlatformAdminContext.Provider value={{ admin, token, login, logout, isLoading }}>
      {children}
    </PlatformAdminContext.Provider>
  );
}

export function usePlatformAdmin() {
  const context = useContext(PlatformAdminContext);
  if (context === undefined) {
    throw new Error('usePlatformAdmin must be used within a PlatformAdminProvider');
  }
  return context;
}
