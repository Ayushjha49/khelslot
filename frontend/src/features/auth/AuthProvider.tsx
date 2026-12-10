import { type ReactNode, useEffect, useMemo, useState } from 'react';

import { onSessionExpired, refreshSession } from '../../api/api-client';
import type { User } from '../../api/api-types';
import {
  type LoginInput,
  logIn,
  logOut,
  type RegisterInput,
  registerAccount,
} from '../../api/auth-api';
import { AuthContext, type AuthContextValue } from './auth-context';

// One state value instead of separate `user` + `isLoading`: "loading AND logged in" can't exist.
type AuthState =
  { status: 'loading' } | { status: 'authenticated'; user: User } | { status: 'guest' };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });

  // On startup (incl. every page reload): the access token is gone from memory, but the httpOnly
  // refresh cookie survives. Trade it for a new session; no cookie or an invalid one → guest.
  useEffect(() => {
    let isCurrent = true;
    refreshSession()
      .then(({ user }) => {
        if (isCurrent) setState({ status: 'authenticated', user });
      })
      .catch(() => {
        if (isCurrent) setState({ status: 'guest' });
      });
    return () => {
      isCurrent = false;
    };
  }, []);

  // A refresh failed in the middle of the session (see api-client.ts): log out locally.
  useEffect(() => onSessionExpired(() => setState({ status: 'guest' })), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status: state.status,
      user: state.status === 'authenticated' ? state.user : null,
      login: async (input: LoginInput) => {
        const user = await logIn(input);
        setState({ status: 'authenticated', user });
        return user;
      },
      register: async (input: RegisterInput) => {
        const user = await registerAccount(input);
        setState({ status: 'authenticated', user });
        return user;
      },
      logout: async () => {
        try {
          await logOut();
        } finally {
          setState({ status: 'guest' });
        }
      },
    }),
    [state],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}
