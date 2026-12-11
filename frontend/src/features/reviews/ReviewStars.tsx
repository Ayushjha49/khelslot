const STARS = [1, 2, 3, 4, 5];

/** "★★★★☆" for one review. Screen readers hear "Rated 4 out of 5" instead of five symbols. */
export function ReviewStars({ rating }: { rating: number }) {
  return (
    <span className="text-star" role="img" aria-label={`Rated ${rating} out of 5`}>
      {STARS.map((star) => (star <= rating ? '★' : '☆')).join('')}
    </span>
  );
}
