import type { Role } from '../../api/api-types';

/** Where a user lands after login/register when they weren't on their way somewhere else. */
export function getHomePath(role: Role): string {
  return role === 'OWNER' ? '/owner' : '/';
}

/** What RequireAuth (or a "log in to book" link) leaves in the router state for the login page. */
export type LoginRedirectState = {
  /** The page to return to, query string included. */
  from?: string;
  /** Roles that page accepts; missing means any logged-in user. */
  allowedRoles?: Role[];
};

/**
 * After login: back to the page they came from, unless their role can't open it (an owner who
 * clicked "My bookings" while logged out). Then their own home, never a "Not allowed" page.
 */
export function getPostLoginPath(redirect: LoginRedirectState | null, role: Role): string {
  const canOpen = !redirect?.allowedRoles || redirect.allowedRoles.includes(role);
  return redirect?.from && canOpen ? redirect.from : getHomePath(role);
}
