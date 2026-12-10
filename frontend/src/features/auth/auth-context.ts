import { createContext } from 'react';

import type { User } from '../../api/api-types';
import type { LoginInput, RegisterInput } from '../../api/auth-api';

// 'loading' = we don't know yet (the startup refresh is in flight). Guards must wait for it,
// or a logged-in user would be bounced to /login on every page reload.
export type AuthStatus = 'loading' | 'authenticated' | 'guest';

export type AuthContextValue = {
  status: AuthStatus;
  user: User | null;
  login: (input: LoginInput) => Promise<User>;
  register: (input: RegisterInput) => Promise<User>;
  logout: () => Promise<void>;
};

// Kept apart from AuthProvider.tsx: a file that exports a component should export only components,
// so Vite's hot reload can swap it without losing state.
export const AuthContext = createContext<AuthContextValue | null>(null);
