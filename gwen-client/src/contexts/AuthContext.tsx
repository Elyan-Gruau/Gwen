import type { ReactNode } from 'react';
import { createContext, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { type DTOUser, useGetCurrentUser } from 'gwen-generated-api';
import { hasAuthToken, initializeAuth, logout as logoutUser } from '../hooks/apis/AuthAPI';

interface AuthContextType {
  isInitialized: boolean;
  isAuthenticated: boolean;
  user: DTOUser | null;
  logout: () => void;
  setUser: (user: DTOUser | null) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const queryClient = useQueryClient();
  const [isInitialized, setIsInitialized] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [user, setUser] = useState<DTOUser | null>(null);

  useEffect(() => {
    initializeAuth();
  }, []);

  const {
    data: currentUser,
    isLoading,
    isError,
  } = useGetCurrentUser({
    query: {
      enabled: hasAuthToken(),
      retry: false,
    },
  });

  useEffect(() => {
    if (isLoading) {
      return;
    }

    if (currentUser && hasAuthToken()) {
      setUser(currentUser as DTOUser);
      setIsAuthenticated(true);
    } else if (isError) {
      setUser(null);
      setIsAuthenticated(false);
    }

    setIsInitialized(true);
  }, [currentUser, isLoading, isError]);

  const handleLogout = () => {
    logoutUser();
    queryClient.clear();
    setUser(null);
    setIsAuthenticated(false);
  };

  const handleSetUser = (newUser: DTOUser | null) => {
    setUser(newUser);
    if (newUser) {
      setIsAuthenticated(true);
    } else {
      setIsAuthenticated(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        isInitialized,
        isAuthenticated,
        user,
        logout: handleLogout,
        setUser: handleSetUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuthContext = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};
