import { useState } from 'react';
import { Link } from 'react-router';

import { approveVenue, rejectVenue } from '../../api/admin-api';
import { getApiErrorMessage } from '../../api/api-client';
import type { AdminVenue } from '../../api/api-types';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { ErrorMessage } from '../../components/ErrorMessage';
import { TEXT_LINK_CLASS } from '../../components/ui-classes';
import { useAdminAction } from '../../hooks/useAdminAction';
import { formatKathmanduDay } from '../../lib/kathmandu-date';
import { VenueImage } from '../venues/VenueImage';
import { VenueStatusBadges } from '../venues/VenueStatusBadges';
import { ReasonForm } from './ReasonForm';

/** One venue as the admin judges it: what the owner submitted, who they are, and the decision. */
export function AdminVenueCard({ venue }: { venue: AdminVenue }) {
  const [isRejecting, setIsRejecting] = useState(false);
  const approve = useAdminAction(() => approveVenue(venue.id));
  const reject = useAdminAction((reason: string) => rejectVenue(venue.id, reason));
  const error = approve.error ?? reject.error;

  function handleReject(reason: string) {
    reject.mutate(reason, { onSuccess: () => setIsRejecting(false) });
  }

  return (
    <li>
      <Card className="flex flex-col gap-4 p-4 sm:flex-row">
        {venue.images[0] && (
          <VenueImage
            url={venue.images[0]}
            venueName={venue.name}
            widthPx={320}
            className="h-32 w-full shrink-0 rounded-xl object-cover sm:w-48"
          />
        )}
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-lg font-bold text-ink">{venue.name}</h2>
            <VenueStatusBadges status={venue.status} isActive={venue.isActive} />
          </div>
          <p className="text-sm text-muted">
            {venue.address} · {venue.area} · {venue._count.courts}{' '}
            {venue._count.courts === 1 ? 'court' : 'courts'} · {venue.images.length} photos ·
            submitted {formatKathmanduDay(venue.createdAt)}
          </p>
          <p className="text-sm text-ink">{venue.description}</p>
          <p className="text-sm text-muted">
            Owner: <span className="text-ink">{venue.owner.name}</span>, {venue.owner.email},{' '}
            {venue.owner.phone}
            {venue.owner.deactivatedAt && ' (account deactivated)'}
          </p>
          {venue.rejectionReason && (
            <p className="text-sm text-danger">Last rejection: {venue.rejectionReason}</p>
          )}
          {venue.status === 'APPROVED' && (
            <p>
              <Link to={`/venues/${venue.slug}`} className={`text-sm ${TEXT_LINK_CLASS}`}>
                Open public page
              </Link>
            </p>
          )}

          {error && <ErrorMessage message={getApiErrorMessage(error)} />}
          {isRejecting ? (
            <ReasonForm
              label="Reason (the owner sees this)"
              minLength={10}
              submitLabel={venue.status === 'APPROVED' ? 'Take down' : 'Reject'}
              isPending={reject.isPending}
              onSubmit={handleReject}
              onCancel={() => setIsRejecting(false)}
            />
          ) : (
            <div className="flex flex-wrap gap-2 pt-1">
              {venue.status !== 'APPROVED' && (
                <Button onClick={() => approve.mutate(undefined)} disabled={approve.isPending}>
                  {approve.isPending ? 'Approving…' : 'Approve'}
                </Button>
              )}
              {venue.status !== 'REJECTED' && (
                <Button variant="danger" onClick={() => setIsRejecting(true)}>
                  {venue.status === 'APPROVED' ? 'Take down' : 'Reject'}
                </Button>
              )}
            </div>
          )}
        </div>
      </Card>
    </li>
  );
}
