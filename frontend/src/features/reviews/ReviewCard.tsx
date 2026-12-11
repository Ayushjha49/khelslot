import type { ReactNode } from 'react';

import type { Review } from '../../api/api-types';
import { formatLongDate, getKathmanduToday } from '../../lib/kathmandu-date';
import { ReviewStars } from './ReviewStars';

/** One review, with the venue's reply under it. `children` = extra owner controls (reply form). */
export function ReviewCard({ review, children }: { review: Review; children?: ReactNode }) {
  return (
    <li className="space-y-2 rounded-2xl border border-border bg-surface p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-semibold text-ink">{review.authorName}</p>
        <ReviewStars rating={review.rating} />
      </div>
      <p className="text-xs text-muted">
        Played on {review.courtName}, {formatLongDate(getKathmanduToday(new Date(review.playedAt)))}
      </p>
      {review.comment && <p className="whitespace-pre-line text-ink">{review.comment}</p>}
      {review.ownerReply && (
        <div className="rounded-xl bg-bg p-3 text-sm">
          <p className="font-medium text-ink">Reply from the venue</p>
          <p className="whitespace-pre-line text-ink">{review.ownerReply}</p>
        </div>
      )}
      {children}
    </li>
  );
}
