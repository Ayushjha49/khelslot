import type { AdminReviewQuery, AdminReviewState } from '../api/admin-api';
import { AdminListState } from '../features/admin/AdminListState';
import { AdminReviewCard } from '../features/admin/AdminReviewCard';
import { FilterPills } from '../features/admin/FilterPills';
import { pickOption } from '../features/admin/pick-option';
import { useAdminReviews } from '../hooks/useAdminReviews';
import { useAdminSearchParams } from '../hooks/useAdminSearchParams';

const STATE_OPTIONS = [
  { value: 'visible', label: 'Visible' },
  { value: 'removed', label: 'Removed' },
  { value: 'all', label: 'All' },
] as const satisfies readonly { value: AdminReviewState; label: string }[];

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest' },
  { value: 'lowest', label: 'Lowest rating' },
] as const satisfies readonly { value: AdminReviewQuery['sort']; label: string }[];

/** /admin/reviews: read reviews across all venues and remove abusive ones. */
export function AdminReviewsPage() {
  const { searchParams, page, setFilter, setPage } = useAdminSearchParams();
  const state = pickOption(STATE_OPTIONS, searchParams.get('state'));
  const sort = pickOption(SORT_OPTIONS, searchParams.get('sort'));
  const { data, isPending, error } = useAdminReviews({ state, sort, page });

  return (
    <div className="space-y-4">
      <title>Reviews · Admin · KhelSlot</title>
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        <FilterPills
          label="Review state"
          options={STATE_OPTIONS}
          value={state}
          onChange={(value) => setFilter('state', value)}
        />
        <FilterPills
          label="Sort"
          options={SORT_OPTIONS}
          value={sort}
          onChange={(value) => setFilter('sort', value)}
        />
      </div>
      <p className="text-sm text-muted">
        A removed review is hidden from the venue page and its rating, but kept here with the
        reason, and can be restored. The player can't post a new review for the same game.
      </p>
      <AdminListState
        isPending={isPending}
        error={error}
        pagination={data?.pagination}
        emptyText="No reviews here."
        onPageChange={setPage}
      >
        {data?.reviews.map((review) => (
          <AdminReviewCard key={review.id} review={review} />
        ))}
      </AdminListState>
    </div>
  );
}
