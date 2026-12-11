import { useEffect, useState } from 'react';

import { getApiErrorMessage } from '../api/api-client';
import type { User } from '../api/api-types';
import { getMe } from '../api/auth-api';

type AccountState =
  { status: 'loading' } | { status: 'loaded'; user: User } | { status: 'error'; message: string };

/**
 * Loads the user from GET /api/auth/me (not from AuthContext) on purpose: it's our first page
 * that calls a protected endpoint, so it exercises the interceptor. If the access token has
 * expired, you'll see a 401 → /auth/refresh → retried /auth/me in the Network tab.
 */
export function AccountPage() {
  const [account, setAccount] = useState<AccountState>({ status: 'loading' });

  useEffect(() => {
    let isCurrent = true;
    getMe()
      .then((user) => {
        if (isCurrent) setAccount({ status: 'loaded', user });
      })
      .catch((error: unknown) => {
        if (isCurrent) setAccount({ status: 'error', message: getApiErrorMessage(error) });
      });
    return () => {
      isCurrent = false;
    };
  }, []);

  if (account.status === 'loading') return <p className="text-muted">Loading account…</p>;
  if (account.status === 'error') return <p className="text-danger">{account.message}</p>;

  const { user } = account;
  return (
    <div className="max-w-md rounded-2xl border border-border bg-surface p-6">
      <title>My account · KhelSlot</title>
      <h1 className="mb-4 text-2xl font-bold text-ink">My account</h1>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-muted">Name</dt>
        <dd>{user.name}</dd>
        <dt className="text-muted">Email</dt>
        <dd>{user.email}</dd>
        <dt className="text-muted">Phone</dt>
        <dd>{user.phone}</dd>
        <dt className="text-muted">Account type</dt>
        <dd>{user.role.toLowerCase()}</dd>
      </dl>
    </div>
  );
}
