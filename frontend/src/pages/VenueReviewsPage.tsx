import { useState } from 'react';
import { Link, useParams } from 'react-router';

import { getApiErrorMessage } from '../api/api-client';
import { ErrorMessage } from '../components/ErrorMessage';
import { Pagination } from '../components/Pagination';
import { TEXT_LINK_CLASS } from '../components/ui-classes';
import { RatingBreakdown } from '../features/reviews/RatingBreakdown';
import { ReplyForm } from '../features/reviews/ReplyForm';
import { ReviewCard } from '../features/reviews/ReviewCard';
import { useMyVenue } from '../hooks/useMyVenue';
import { useMyVenueReviews } from '../hooks/useMyVenueReviews';

/** /owner/venues/:venueId/reviews: read what players wrote, and answer them publicly. */
export function VenueReviewsPage() {
  const { venueId = '' } = useParams();
  const [page, setPage] = useState(1);
  const { data: venue } = useMyVenue(venueId);
  const { data, isPending, error } = useMyVenueReviews(venueId, page);

  return (
    <div className="max-w-3xl space-y-6">
      <title>{`Reviews · ${venue?.name ?? 'Venue'} · KhelSlot`}</title>
      <div className="space-y-2">
        <Link to="/owner" className="text-sm text-accent-ink hover:underline">
          ← My venues
        </Link>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-2xl font-bold text-ink">{venue?.name ?? 'Venue'}: reviews</h1>
          <div className="flex gap-4 text-sm">
            <Link to={`/owner/venues/${venueId}`} className={TEXT_LINK_CLASS}>
              Edit venue
            </Link>
            <Link to={`/owner/venues/${venueId}/dashboard`} className={TEXT_LINK_CLASS}>
              Dashboard
            </Link>
          </div>
        </div>
        <p className="text-sm text-muted">
          Each review comes from a completed booking. Your reply is shown publicly under it.
        </p>
      </div>

      {isPending && <p className="text-muted">Loading reviews…</p>}
      {error && <ErrorMessage message={getApiErrorMessage(error)} />}
      {data &&
        (data.reviews.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border bg-surface p-8 text-center text-muted">
            No reviews yet. Players can review after a completed game.
          </p>
        ) : (
          <>
            <RatingBreakdown ratingCounts={data.ratingCounts} />
            <ul className="space-y-3">
              {data.reviews.map((review) => (
                <ReviewCard key={review.id} review={review}>
                  <ReplyForm review={review} />
                </ReviewCard>
              ))}
            </ul>
            <Pagination
              page={page}
              totalPages={data.pagination.totalPages}
              onPageChange={setPage}
            />
          </>
        ))}
    </div>
  );
}
