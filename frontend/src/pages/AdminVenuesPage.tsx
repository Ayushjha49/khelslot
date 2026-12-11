import type { VenueStatus } from '../api/api-types';
import { AdminListState } from '../features/admin/AdminListState';
import { AdminSearchInput } from '../features/admin/AdminSearchInput';
import { AdminVenueCard } from '../features/admin/AdminVenueCard';
import { FilterPills } from '../features/admin/FilterPills';
import { pickOption } from '../features/admin/pick-option';
import { useAdminSearchParams } from '../hooks/useAdminSearchParams';
import { useAdminVenues } from '../hooks/useAdminVenues';

type StatusFilter = VenueStatus | 'ALL';

const STATUS_OPTIONS = [
  { value: 'PENDING_APPROVAL', label: 'Waiting for approval' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'ALL', label: 'All' },
] as const satisfies readonly { value: StatusFilter; label: string }[];

/** /admin/venues: the approval queue by default; approve, reject or take down. */
export function AdminVenuesPage() {
  const { searchParams, page, setFilter, setPage } = useAdminSearchParams();
  const status = pickOption(STATUS_OPTIONS, searchParams.get('status'));
  const search = searchParams.get('search') ?? '';
  const { data, isPending, error } = useAdminVenues({
    status: status === 'ALL' ? undefined : status,
    search: search || undefined,
    page,
  });

  return (
    <div className="space-y-4">
      <title>Venues · Admin · KhelSlot</title>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <FilterPills
          label="Venue status"
          options={STATUS_OPTIONS}
          value={status}
          onChange={(value) => setFilter('status', value)}
        />
        <AdminSearchInput
          label="Search venues"
          placeholder="Venue, area or owner"
          initialValue={search}
          onSearch={(value) => setFilter('search', value)}
        />
      </div>
      {status === 'PENDING_APPROVAL' && (
        <p className="text-sm text-muted">
          Oldest first. Approved venues are public at once; a rejection reason is emailed to the
          owner, who can fix the venue and submit it again.
        </p>
      )}
      <AdminListState
        isPending={isPending}
        error={error}
        pagination={data?.pagination}
        emptyText={status === 'PENDING_APPROVAL' ? 'Nothing waiting. All caught up.' : 'No venues.'}
        onPageChange={setPage}
      >
        {data?.venues.map((venue) => (
          <AdminVenueCard key={venue.id} venue={venue} />
        ))}
      </AdminListState>
    </div>
  );
}
