import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router';

import type { Role } from '../api/api-types';
import { type LoginRedirectState } from '../features/auth/home-path';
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
    return <p className="text-muted">Loading…</p>;
  }

  if (!user) {
    // Remember where they were going, query string included (e.g. Khalti's ?pidx=…), so login
    // can send them back to exactly that page, and who may open it, so login can send anyone
    // else to their own home instead.
    const redirect: LoginRedirectState = {
      from: `${location.pathname}${location.search}`,
      allowedRoles: roles,
    };
    return <Navigate to="/login" replace state={redirect} />;
  }

  if (roles && !roles.includes(user.role)) {
    return (
      <div className="rounded-2xl border border-held bg-warning-soft p-6">
        <h1 className="text-lg font-semibold text-warning-ink">Not allowed</h1>
        <p className="mt-1 text-warning-ink">
          This page is only for {roles.join(' / ').toLowerCase()} accounts.
        </p>
        <Link to="/" className="mt-3 inline-block text-accent-ink underline">
          Back to home
        </Link>
      </div>
    );
  }

  return children;
}
