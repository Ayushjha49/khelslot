import { useState } from 'react';

import { getApiErrorMessage } from '../../api/api-client';
import { ErrorMessage } from '../../components/ErrorMessage';
import { Pagination } from '../../components/Pagination';
import { useVenueReviews } from '../../hooks/useVenueReviews';
import { VenueRating } from '../venues/VenueRating';
import { RatingBreakdown } from './RatingBreakdown';
import { ReviewCard } from './ReviewCard';

type VenueReviewsSectionProps = {
  slug: string;
  averageRating: number | null;
  reviewCount: number;
};

/** The venue page's reviews: average, star breakdown, then the reviews newest first. */
export function VenueReviewsSection({
  slug,
  averageRating,
  reviewCount,
}: VenueReviewsSectionProps) {
  // Local state, not the URL: the page's URL already carries ?court=&date= for the slot grid.
  const [page, setPage] = useState(1);
  const { data, isPending, error } = useVenueReviews(slug, page);

  return (
    <section id="reviews" className="space-y-3" aria-labelledby="reviews-heading">
      <h2 id="reviews-heading" className="text-lg font-semibold text-ink">
        Reviews
      </h2>
      <p className="text-sm text-muted">Only players who played here can leave a review.</p>

      {reviewCount === 0 ? (
        <p className="text-muted">No reviews yet.</p>
      ) : (
        <div className="flex flex-wrap items-center gap-6">
          <VenueRating averageRating={averageRating} reviewCount={reviewCount} />
          {data && <RatingBreakdown ratingCounts={data.ratingCounts} />}
        </div>
      )}

      {error && <ErrorMessage message={getApiErrorMessage(error)} />}
      {isPending && reviewCount > 0 && <p className="text-muted">Loading reviews…</p>}
      {data && data.reviews.length > 0 && (
        <>
          <ul className="space-y-3">
            {data.reviews.map((review) => (
              <ReviewCard key={review.id} review={review} />
            ))}
          </ul>
          <Pagination page={page} totalPages={data.pagination.totalPages} onPageChange={setPage} />
        </>
      )}
    </section>
  );
}
