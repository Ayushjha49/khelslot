const STARS_HIGH_TO_LOW = [5, 4, 3, 2, 1];

/** "5 ★ ▇▇▇▇▇▇ 9" rows: how the ratings are spread, not just their average. */
export function RatingBreakdown({ ratingCounts }: { ratingCounts: Record<string, number> }) {
  const total = Object.values(ratingCounts).reduce((sum, count) => sum + count, 0);
  if (total === 0) return null;

  return (
    <dl className="w-full max-w-xs space-y-1 text-sm">
      {STARS_HIGH_TO_LOW.map((star) => {
        const count = ratingCounts[star] ?? 0;
        return (
          <div key={star} className="grid grid-cols-[2.5rem_1fr_2rem] items-center gap-2">
            <dt className="text-muted">
              {star} <span aria-hidden="true">★</span>
              <span className="sr-only">{star === 1 ? 'star' : 'stars'}</span>
            </dt>
            <div className="h-2 rounded-full bg-booked" aria-hidden="true">
              <div
                className="h-2 rounded-full bg-star"
                style={{ width: `${(count / total) * 100}%` }}
              />
            </div>
            <dd className="text-right text-muted">{count}</dd>
          </div>
        );
      })}
    </dl>
  );
}
