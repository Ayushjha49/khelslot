import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useNavigate } from 'react-router';

import { getApiErrorMessage } from '../api/api-client';
import { TextField } from '../components/TextField';
import { type RegisterFormValues, registerSchema } from '../features/auth/auth-schemas';
import { getHomePath } from '../features/auth/home-path';
import { useAuth } from '../hooks/useAuth';

const ROLE_OPTIONS = [
  { value: 'PLAYER', label: 'I want to book courts' },
  { value: 'OWNER', label: 'I own a futsal venue' },
] as const;

export function RegisterPage() {
  const { user, register: registerAccount } = useAuth();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { role: 'PLAYER' },
  });

  async function handleRegister(values: RegisterFormValues) {
    try {
      // confirmPassword is a form-only field: the API doesn't know about it.
      const newUser = await registerAccount({
        name: values.name,
        email: values.email,
        phone: values.phone,
        password: values.password,
        role: values.role,
      });
      navigate(getHomePath(newUser.role), { replace: true });
    } catch (error) {
      setError('root.server', { message: getApiErrorMessage(error) });
    }
  }

  if (user) {
    return <Navigate to={getHomePath(user.role)} replace />;
  }

  return (
    <div className="mx-auto max-w-sm rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <h1 className="mb-6 text-2xl font-bold text-slate-900">Create an account</h1>

      <form onSubmit={handleSubmit(handleRegister)} noValidate className="space-y-4">
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-slate-700">Account type</legend>
          <div className="grid grid-cols-2 gap-2">
            {ROLE_OPTIONS.map((option) => (
              <label
                key={option.value}
                className="flex cursor-pointer items-center gap-2 rounded-md border border-slate-300 p-2 text-sm has-checked:border-emerald-600 has-checked:bg-emerald-50"
              >
                <input type="radio" value={option.value} {...register('role')} />
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>

        <TextField
          label="Full name"
          autoComplete="name"
          error={errors.name?.message}
          {...register('name')}
        />
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email')}
        />
        <TextField
          label="Mobile number"
          type="tel"
          inputMode="numeric"
          autoComplete="tel"
          placeholder="98XXXXXXXX"
          error={errors.phone?.message}
          {...register('phone')}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="new-password"
          error={errors.password?.message}
          {...register('password')}
        />
        <TextField
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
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
          {isSubmitting ? 'Creating account…' : 'Sign up'}
        </button>
      </form>

      <p className="mt-4 text-center text-sm text-slate-600">
        Already have an account?{' '}
        <Link to="/login" className="text-emerald-700 underline">
          Log in
        </Link>
      </p>
    </div>
  );
}
