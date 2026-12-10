import { useContext } from 'react';

import { AuthContext, type AuthContextValue } from '../features/auth/auth-context';

/** Current user + login/register/logout. Must be used inside <AuthProvider>. */
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    // Fails loudly in development instead of silently returning "logged out".
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return context;
}
