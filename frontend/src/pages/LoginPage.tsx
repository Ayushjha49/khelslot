import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';

import { getApiErrorMessage } from '../api/api-client';
import { TextField } from '../components/TextField';
import { type LoginFormValues, loginSchema } from '../features/auth/auth-schemas';
import { getHomePath } from '../features/auth/home-path';
import { useAuth } from '../hooks/useAuth';

// Seeded demo accounts (backend/prisma/seed.ts), so a visitor can try the app in one click.
// Public on purpose: they're also listed in the README.
const DEMO_PASSWORD = 'khelslot123';
const DEMO_ACCOUNTS = [
  { label: 'Log in as demo player', email: 'sita@example.com' },
  { label: 'Log in as demo owner', email: 'ramesh@example.com' },
] as const;

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  // Set by RequireAuth when it redirected here from a protected page.
  const redirectTo = (location.state as { from?: string } | null)?.from;

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({ resolver: zodResolver(loginSchema) });

  async function handleLogin(values: LoginFormValues) {
    try {
      const loggedInUser = await login(values);
      navigate(redirectTo ?? getHomePath(loggedInUser.role), { replace: true });
    } catch (error) {
      // `root.*` errors belong to the whole form, not to one field.
      setError('root.server', { message: getApiErrorMessage(error) });
    }
  }

  function handleDemoLogin(email: string) {
    // Fill the form visibly, then submit through the same path as a normal login.
    setValue('email', email);
    setValue('password', DEMO_PASSWORD);
    void handleSubmit(handleLogin)();
  }

  if (user) {
    return <Navigate to={redirectTo ?? getHomePath(user.role)} replace />;
  }

  return (
    <div className="mx-auto max-w-sm rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <h1 className="mb-6 text-2xl font-bold text-slate-900">Log in</h1>

      {/* noValidate: let Zod show our messages instead of the browser's built-in popups. */}
      <form onSubmit={handleSubmit(handleLogin)} noValidate className="space-y-4">
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email')}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password')}
        />

        {errors.root?.server && (
          <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">
            {errors.root.server.message}
          </p>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-md bg-emerald-600 py-2 font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          {isSubmitting ? 'Logging in…' : 'Log in'}
        </button>
      </form>

      <div className="mt-6 space-y-2 border-t border-slate-200 pt-4">
        {DEMO_ACCOUNTS.map((account) => (
          <button
            key={account.email}
            type="button"
            disabled={isSubmitting}
            onClick={() => handleDemoLogin(account.email)}
            className="w-full rounded-md border border-emerald-600 py-2 text-sm font-medium text-emerald-700 hover:bg-emerald-50 disabled:opacity-60"
          >
            {account.label}
          </button>
        ))}
      </div>

      <p className="mt-4 text-center text-sm text-slate-600">
        No account?{' '}
        <Link to="/register" className="text-emerald-700 underline">
          Sign up
        </Link>
      </p>
    </div>
  );
}
