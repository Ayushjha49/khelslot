import type { AdminUserState } from '../api/admin-api';
import type { Role } from '../api/api-types';
import { AdminListState } from '../features/admin/AdminListState';
import { AdminSearchInput } from '../features/admin/AdminSearchInput';
import { AdminUserRow } from '../features/admin/AdminUserRow';
import { FilterPills } from '../features/admin/FilterPills';
import { pickOption } from '../features/admin/pick-option';
import { useAdminSearchParams } from '../hooks/useAdminSearchParams';
import { useAdminUsers } from '../hooks/useAdminUsers';

const ROLE_OPTIONS = [
  { value: 'ALL', label: 'Everyone' },
  { value: 'PLAYER', label: 'Players' },
  { value: 'OWNER', label: 'Owners' },
  { value: 'ADMIN', label: 'Admins' },
] as const satisfies readonly { value: Role | 'ALL'; label: string }[];

const STATE_OPTIONS = [
  { value: 'ALL', label: 'Any state' },
  { value: 'active', label: 'Active' },
  { value: 'deactivated', label: 'Deactivated' },
] as const satisfies readonly { value: AdminUserState | 'ALL'; label: string }[];

/** /admin/users: find an account; deactivate or reactivate it. */
export function AdminUsersPage() {
  const { searchParams, page, setFilter, setPage } = useAdminSearchParams();
  const role = pickOption(ROLE_OPTIONS, searchParams.get('role'));
  const state = pickOption(STATE_OPTIONS, searchParams.get('state'));
  const search = searchParams.get('search') ?? '';
  const { data, isPending, error } = useAdminUsers({
    role: role === 'ALL' ? undefined : role,
    state: state === 'ALL' ? undefined : state,
    search: search || undefined,
    page,
  });

  return (
    <div className="space-y-4">
      <title>Users · Admin · KhelSlot</title>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          <FilterPills
            label="Role"
            options={ROLE_OPTIONS}
            value={role}
            onChange={(value) => setFilter('role', value === 'ALL' ? undefined : value)}
          />
          <FilterPills
            label="Account state"
            options={STATE_OPTIONS}
            value={state}
            onChange={(value) => setFilter('state', value === 'ALL' ? undefined : value)}
          />
        </div>
        <AdminSearchInput
          label="Search users"
          placeholder="Name, email or phone"
          initialValue={search}
          onSearch={(value) => setFilter('search', value)}
        />
      </div>
      <AdminListState
        isPending={isPending}
        error={error}
        pagination={data?.pagination}
        emptyText="No users match."
        onPageChange={setPage}
      >
        {data?.users.map((user) => (
          <AdminUserRow key={user.id} user={user} />
        ))}
      </AdminListState>
    </div>
  );
}
