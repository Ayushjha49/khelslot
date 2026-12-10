/** "★ 4.5 (12)", or "No reviews yet". Reviews themselves arrive in a later stage. */
export function VenueRating({
  averageRating,
  reviewCount,
}: {
  averageRating: number | null;
  reviewCount: number;
}) {
  if (averageRating === null) {
    return <span className="text-sm text-slate-500">No reviews yet</span>;
  }
  return (
    <span className="text-sm text-slate-700">
      <span aria-hidden="true" className="text-amber-500">
        ★
      </span>{' '}
      <span className="sr-only">Rated </span>
      {averageRating.toFixed(1)}
      <span className="sr-only"> out of 5</span>{' '}
      <span className="text-slate-500">
        ({reviewCount} {reviewCount === 1 ? 'review' : 'reviews'})
      </span>
    </span>
  );
}
