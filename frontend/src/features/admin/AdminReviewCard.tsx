import { useState } from 'react';
import { Link } from 'react-router';

import { removeReview, restoreReview } from '../../api/admin-api';
import { getApiErrorMessage } from '../../api/api-client';
import type { AdminReview } from '../../api/api-types';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { ErrorMessage } from '../../components/ErrorMessage';
import { BADGE_CLASS, TEXT_LINK_CLASS } from '../../components/ui-classes';
import { useAdminAction } from '../../hooks/useAdminAction';
import { formatKathmanduDay } from '../../lib/kathmandu-date';
import { ReviewStars } from '../reviews/ReviewStars';
import { ReasonForm } from './ReasonForm';

/** One review with its full author, and remove (with a reason) / restore. */
export function AdminReviewCard({ review }: { review: AdminReview }) {
  const [isRemoving, setIsRemoving] = useState(false);
  const remove = useAdminAction((reason: string) => removeReview(review.id, reason));
  const restore = useAdminAction(() => restoreReview(review.id));
  const error = remove.error ?? restore.error;
  const isRemoved = review.removedAt !== null;

  return (
    <li>
      <Card className={`space-y-2 p-4 ${isRemoved ? 'opacity-75' : ''}`}>
        <div className="flex flex-wrap items-center gap-2">
          <ReviewStars rating={review.rating} />
          <Link to={`/venues/${review.venue.slug}`} className={`text-sm ${TEXT_LINK_CLASS}`}>
            {review.venue.name}
          </Link>
          {isRemoved && (
            <span className={`${BADGE_CLASS} bg-danger-soft text-danger`}>Removed</span>
          )}
        </div>
        {review.comment ? (
          <p className="text-ink">{review.comment}</p>
        ) : (
          <p className="text-sm text-muted italic">No comment, rating only.</p>
        )}
        <p className="text-xs text-muted">
          {review.user.name} ({review.user.email}) · played{' '}
          {formatKathmanduDay(review.booking.startsAt)} · written{' '}
          {formatKathmanduDay(review.createdAt)}
        </p>
        {review.ownerReply && (
          <p className="border-l-2 border-border pl-3 text-sm text-muted">
            Owner's reply: {review.ownerReply}
          </p>
        )}
        {review.removedAt && (
          <p className="text-sm text-danger">
            Removed {formatKathmanduDay(review.removedAt)}: {review.removalReason}
          </p>
        )}

        {error && <ErrorMessage message={getApiErrorMessage(error)} />}
        {isRemoved ? (
          <Button
            variant="outline"
            onClick={() => restore.mutate(undefined)}
            disabled={restore.isPending}
          >
            {restore.isPending ? 'Restoring…' : 'Restore'}
          </Button>
        ) : isRemoving ? (
          <ReasonForm
            label="Why is it removed? (kept for the record)"
            minLength={5}
            submitLabel="Remove review"
            isPending={remove.isPending}
            onSubmit={(reason) => remove.mutate(reason, { onSuccess: () => setIsRemoving(false) })}
            onCancel={() => setIsRemoving(false)}
          />
        ) : (
          <Button variant="danger" onClick={() => setIsRemoving(true)}>
            Remove
          </Button>
        )}
      </Card>
    </li>
  );
}
