import { useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';

import {
  Link,
  useLocation,
  useNavigate,
} from 'react-router-dom';

import {
  acceptInvitation,
  errorMessage,
  registerCompany,
} from '../api/client';

import { useAuth } from '../auth/AuthContext';

import {
  Brand,
  ErrorMessage,
  Field,
} from '../components/ui';

function AuthLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <aside className="flex flex-col justify-between
        bg-brand-600 p-8 text-white lg:p-14"
      >
        <Brand light />

        <div className="my-12 max-w-lg space-y-5">
          <h1 className="text-4xl leading-tight lg:text-5xl">
            Work flows better when everyone knows
            what comes next.
          </h1>

          <p className="text-lg text-indigo-100">
            Configure processes. Submit requests.
            Make decisions with confidence.
          </p>
        </div>

        <p className="text-indigo-200">
          Your company&apos;s workflow workspace.
        </p>
      </aside>

      <section className="flex items-center justify-center
        bg-white p-8"
      >
        <div className="w-full max-w-sm">
          {children}
        </div>
      </section>
    </main>
  );
}

interface AuthFormProps {
  title: string;
  description: string;
  submitLabel: string;
  children: ReactNode;
  footer?: ReactNode;
  onSubmit: (data: FormData) => Promise<void>;
}

function AuthForm({
  title,
  description,
  submitLabel,
  children,
  footer,
  onSubmit,
}: AuthFormProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (busy) return;

    const data = new FormData(event.currentTarget);

    setBusy(true);
    setError(null);

    try {
      await onSubmit(data);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1>{title}</h1>
        <p className="text-slate-500">{description}</p>
      </header>

      <form className="space-y-4" onSubmit={handleSubmit}>
        <ErrorMessage message={error} />

        <fieldset disabled={busy} className="space-y-4">
          {children}
        </fieldset>

        <button
          type="submit"
          disabled={busy}
          className="btn-primary w-full"
        >
          {busy ? 'Please wait...' : submitLabel}
        </button>
      </form>

      {footer && (
        <div className="text-center text-slate-500">
          {footer}
        </div>
      )}
    </div>
  );
}

function getText(data: FormData, key: string): string {
  return String(data.get(key) ?? '');
}

function newPassword(data: FormData): string {
  const password = getText(data, 'password');
  const confirmation = getText(data, 'confirmation');

  if (Array.from(password).length < 15) {
    throw new Error(
      'Password must contain at least 15 characters.',
    );
  }

  if (new TextEncoder().encode(password).length > 72) {
    throw new Error(
      'Password must not exceed 72 UTF-8 bytes.',
    );
  }

  if (password !== confirmation) {
    throw new Error('Passwords do not match.');
  }

  return password;
}

function NewPasswordFields() {
  return (
    <>
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        required
      />

      <p className="text-xs text-slate-500">
        At least 15 characters, maximum 72 UTF-8 bytes.
      </p>

      <Field
        label="Confirm password"
        name="confirmation"
        type="password"
        autoComplete="new-password"
        required
      />
    </>
  );
}

export function LoginPage() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const state = location.state as {
    message?: string;
    from?: string;
  } | null;

  return (
    <AuthLayout>
      <AuthForm
        title="Welcome back"
        description="Sign in to your company workspace."
        submitLabel="Sign in"
        onSubmit={async (data) => {
          await signIn({
            email: getText(data, 'email').trim(),
            password: getText(data, 'password'),
          });

          navigate(
            state?.from === '/organization'
              ? '/organization'
              : '/dashboard',
            { replace: true },
          );
        }}
        footer={
          <>
            New company?{' '}
            <Link
              to="/register"
              className="font-medium text-brand-600"
            >
              Register your workspace
            </Link>
          </>
        }
      >
        {state?.message && (
          <p role="status" className="success-message">
            {state.message}
          </p>
        )}

        <Field
          label="Email address"
          name="email"
          type="email"
          autoComplete="username"
          required
        />

        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </AuthForm>
    </AuthLayout>
  );
}

export function RegisterPage() {
  const navigate = useNavigate();

  return (
    <AuthLayout>
      <AuthForm
        title="Create your workspace"
        description="Register your company and administrator account."
        submitLabel="Create workspace"
        onSubmit={async (data) => {
          await registerCompany({
            companyName: getText(data, 'companyName').trim(),
            name: getText(data, 'name').trim(),
            email: getText(data, 'email').trim(),
            password: newPassword(data),
          });

          navigate('/login', {
            replace: true,
            state: {
              message:
                'Workspace created successfully. You can now sign in.',
            },
          });
        }}
        footer={
          <>
            Already registered?{' '}
            <Link to="/login" className="text-brand-600">
              Sign in
            </Link>
          </>
        }
      >
        <Field
          label="Company name"
          name="companyName"
          autoComplete="organization"
          required
        />

        <Field
          label="Your full name"
          name="name"
          autoComplete="name"
          required
        />

        <Field
          label="Work email"
          name="email"
          type="email"
          autoComplete="email"
          required
        />

        <NewPasswordFields />
      </AuthForm>
    </AuthLayout>
  );
}

export function AcceptInvitePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signOut } = useAuth();

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [token] = useState(
    () =>
      new URLSearchParams(location.hash.slice(1))
        .get('token') ?? '',
  );

  useEffect(() => {
    if (location.hash) {
      navigate(location.pathname + location.search, {
        replace: true,
      });
    }
  }, [
    location.hash,
    location.pathname,
    location.search,
    navigate,
  ]);

  if (!token) {
    return (
      <AuthLayout>
        <div className="space-y-4">
          <h1>Invitation link required</h1>

          <p>
            Open the original invitation link sent
            by your administrator.
          </p>

          <Link to="/login" className="text-brand-600">
            Return to sign in
          </Link>
        </div>
      </AuthLayout>
    );
  }

  if (user) {
    return (
      <AuthLayout>
        <div className="space-y-4">
          <h1>Sign out to continue</h1>

          <p>
            You are currently signed in as {user.email}.
            Sign out before activating another account.
          </p>

          <ErrorMessage message={error} />

          <button
            disabled={busy}
            className="btn-primary"
            onClick={async () => {
              setBusy(true);
              setError(null);

              try {
                await signOut();
              } catch (error) {
                setError(errorMessage(error));
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? 'Signing out...' : 'Sign out'}
          </button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <AuthForm
        title="Join your company"
        description="Set a password to activate your invited account."
        submitLabel="Accept invitation"
        onSubmit={async (data) => {
          await acceptInvitation(
            token,
            newPassword(data),
          );

          navigate('/login', {
            replace: true,
            state: {
              message:
                'Invitation accepted. You can now sign in.',
            },
          });
        }}
        footer={
          <Link to="/login" className="text-brand-600">
            Return to sign in
          </Link>
        }
      >
        <NewPasswordFields />
      </AuthForm>
    </AuthLayout>
  );
}