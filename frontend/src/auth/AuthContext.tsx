import {
  createContext,
  useContext,
  useEffect,
  useState,
} from 'react';

import type { ReactNode } from 'react';

import {
  api,
  ApiError,
  errorMessage,
  login,
  logout,
  subscribeSession,
} from '../api/client';

import type {
  LoginInput,
  PublicUser,
} from '../api/types';

type AuthStatus = 'loading' | 'ready' | 'error';

interface AuthContextValue {
  user: PublicUser | null;
  status: AuthStatus;
  error: string | null;
  signIn: (input: LoginInput) => Promise<PublicUser>;
  signOut: () => Promise<void>;
  retry: () => void;
}

const AuthContext =
  createContext<AuthContextValue | null>(null);

export function AuthProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [user, setUser] = useState<PublicUser | null>(null);

  const [status, setStatus] =
    useState<AuthStatus>('loading');

  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;

    const unsubscribe = subscribeSession((nextUser) => {
      if (!active) return;

      setUser(nextUser);
      setStatus('ready');
      setError(null);
    });

    async function restoreSession() {
      try {
        const currentUser =
          await api<PublicUser>('/auth/me');

        if (active) {
          setUser(currentUser);
          setStatus('ready');
        }
      } catch (error) {
        if (!active) return;

        if (
          error instanceof ApiError &&
          error.status === 401
        ) {
          setUser(null);
          setStatus('ready');
          return;
        }

        setError(errorMessage(error));
        setStatus('error');
      }
    }

    void restoreSession();

    return () => {
      active = false;
      unsubscribe();
    };
  }, [attempt]);

  function retry() {
    setStatus('loading');
    setError(null);
    setAttempt((previous) => previous + 1);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        status,
        error,
        signIn: login,
        signOut: logout,
        retry,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      'useAuth must be used within AuthProvider.',
    );
  }

  return context;
}