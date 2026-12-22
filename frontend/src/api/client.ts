import type {
  AuthResponse,
  LoginInput,
  PublicUser,
  RegisterInput,
} from './types';

const API_BASE = (
  import.meta.env.VITE_API_BASE_URL ??
  'http://localhost:3000/api'
).replace(/\/$/, '');

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'An unexpected error occurred.';
}

async function request<T>(
  path: string,
  options: RequestOptions = {},
  csrfToken?: string,
): Promise<T> {
  const headers = new Headers();

  headers.set('Accept', 'application/json');

  if (options.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }

  if (csrfToken) {
    headers.set('X-CSRF-Token', csrfToken);
  }

  const response = await fetch(`${API_BASE}${path}`, {
    method: options.method ?? 'GET',
    credentials: 'include',
    headers,
    body:
      options.body === undefined
        ? undefined
        : JSON.stringify(options.body),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => null);

    const message = Array.isArray(data?.message)
      ? data.message.join('\n')
      : typeof data?.message === 'string'
        ? data.message
        : `Request failed (HTTP ${response.status}).`;

    throw new ApiError(response.status, message);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

// Notify AuthContext when authentication changes.

type SessionListener = (user: PublicUser | null) => void;

const listeners = new Set<SessionListener>();

export function subscribeSession(listener: SessionListener) {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

function publishSession(user: PublicUser | null) {
  listeners.forEach((listener) => listener(user));
}

// Obtain the CSRF token associated with our current session.

async function getCsrfToken(): Promise<string> {
  const result = await request<{ csrfToken: string }>(
    '/auth/csrf',
  );

  return result.csrfToken;
}

// Only one refresh operation may run at a time in this tab.

let refreshInFlight: Promise<AuthResponse> | null = null;
let refreshVersion = 0;
let signingOut = false;

function refreshSession(): Promise<AuthResponse> {
  if (signingOut) {
    return Promise.reject(
      new ApiError(401, 'Signing out.'),
    );
  }

  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      const csrfToken = await getCsrfToken();

      const result = await request<AuthResponse>(
        '/auth/refresh',
        { method: 'POST' },
        csrfToken,
      );

      refreshVersion += 1;
      publishSession(result.user);

      return result;
    })()
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 401) {
          publishSession(null);
        }

        throw error;
      })
      .finally(() => {
        refreshInFlight = null;
      });
  }

  return refreshInFlight;
}

// Protected API requests.

export async function api<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const versionBeforeRequest = refreshVersion;

  const execute = async (): Promise<T> => {
    const method = options.method ?? 'GET';

    const csrfToken =
      method === 'GET'
        ? undefined
        : await getCsrfToken();

    return request<T>(path, options, csrfToken);
  };

  try {
    return await execute();
  } catch (error) {
    if (
      !(error instanceof ApiError) ||
      error.status !== 401 ||
      signingOut
    ) {
      throw error;
    }
  }

  // Another request may already have refreshed our session.

  if (refreshVersion === versionBeforeRequest) {
    await refreshSession();
  }

  // Retry the original request once.

  try {
    return await execute();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      publishSession(null);
    }

    throw error;
  }
}

// Public authentication endpoints.

export async function login(input: LoginInput) {
  const result = await request<AuthResponse>(
    '/auth/login',
    {
      method: 'POST',
      body: input,
    },
  );

  publishSession(result.user);

  return result.user;
}

export function registerCompany(input: RegisterInput) {
  return request<unknown>('/companies', {
    method: 'POST',
    body: input,
  });
}

export function acceptInvitation(
  token: string,
  password: string,
) {
  return request<{ message: string }>(
    '/auth/accept-invite',
    {
      method: 'POST',
      body: { token, password },
    },
  );
}

export async function synchronizeUser() {
  const user = await api<PublicUser>('/auth/me');

  publishSession(user);

  return user;
}

export async function logout(): Promise<void> {
  signingOut = true;

  try {
    if (refreshInFlight) {
      await refreshInFlight.catch(() => undefined);
    }

    const csrfToken = await getCsrfToken();

    await request<void>(
      '/auth/logout',
      { method: 'POST' },
      csrfToken,
    );

    publishSession(null);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      // The session has already expired or been revoked.
      publishSession(null);
      return;
    }

    throw error;
  } finally {
    signingOut = false;
  }
}