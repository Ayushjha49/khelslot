import type { Role } from '../../api/api-types';

/** Where a user lands after login/register when they weren't on their way somewhere else. */
export function getHomePath(role: Role): string {
  return role === 'OWNER' ? '/owner' : '/';
}
