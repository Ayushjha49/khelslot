import { useQueryClient } from '@tanstack/react-query';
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
import { reconnectSocket } from '../../lib/socket';
import { AuthContext, type AuthContextValue } from './auth-context';

// One state value instead of separate `user` + `isLoading`: "loading AND logged in" can't exist.
type AuthState =
  { status: 'loading' } | { status: 'authenticated'; user: User } | { status: 'guest' };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });
  const queryClient = useQueryClient();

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
  // Cached server data belongs to the old session, so it goes too.
  useEffect(
    () =>
      onSessionExpired(() => {
        queryClient.clear();
        setState({ status: 'guest' });
      }),
    [queryClient],
  );

  // Who the live connection speaks for is fixed at connect time: after a login or logout,
  // reconnect so it matches (an owner's venue rooms need the owner's token, a guest must lose them).
  const userId = state.status === 'authenticated' ? state.user.id : null;
  useEffect(() => {
    if (state.status !== 'loading') reconnectSocket();
  }, [state.status, userId]);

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
          // Otherwise the next person to log in on this browser could briefly see this
          // user's cached venues before the refetch.
          queryClient.clear();
          setState({ status: 'guest' });
        }
      },
    }),
    [state, queryClient],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}
