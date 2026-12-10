import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router';

import type { Role } from '../api/api-types';
import { useAuth } from '../hooks/useAuth';

type RequireAuthProps = {
  children: ReactNode;
  /** Leave out to allow any logged-in user. */
  roles?: Role[];
};

/**
 * Route guard. This is UX only, NOT security: anyone can edit the JavaScript in their browser.
 * The real protection is requireAuth/requireRole on the backend; this just avoids showing
 * pages whose API calls would fail anyway.
 */
export function RequireAuth({ children, roles }: RequireAuthProps) {
  const { status, user } = useAuth();
  const location = useLocation();

  // Don't decide before the startup refresh finishes, or every reload would redirect to /login.
  if (status === 'loading') {
    return <p className="text-slate-500">Loading…</p>;
  }

  if (!user) {
    // Remember where they were going, query string included (e.g. Khalti's ?pidx=…), so login
    // can send them back to exactly that page.
    return (
      <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />
    );
  }

  if (roles && !roles.includes(user.role)) {
    return (
      <div className="rounded-lg border border-amber-300 bg-amber-50 p-6">
        <h1 className="text-lg font-semibold text-amber-900">Not allowed</h1>
        <p className="mt-1 text-amber-800">
          This page is only for {roles.join(' / ').toLowerCase()} accounts.
        </p>
        <Link to="/" className="mt-3 inline-block text-emerald-700 underline">
          Back to home
        </Link>
      </div>
    );
  }

  return children;
}
