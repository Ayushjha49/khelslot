/** "★ 4.5 (12 reviews)", or "No reviews yet". The reviews themselves: features/reviews/. */
export function VenueRating({
  averageRating,
  reviewCount,
}: {
  averageRating: number | null;
  reviewCount: number;
}) {
  if (averageRating === null) {
    return <span className="text-sm text-muted">No reviews yet</span>;
  }
  return (
    <span className="text-sm text-ink">
      <span aria-hidden="true" className="text-star">
        ★
      </span>{' '}
      <span className="sr-only">Rated </span>
      {averageRating.toFixed(1)}
      <span className="sr-only"> out of 5</span>{' '}
      <span className="text-muted">
        ({reviewCount} {reviewCount === 1 ? 'review' : 'reviews'})
      </span>
    </span>
  );
}
