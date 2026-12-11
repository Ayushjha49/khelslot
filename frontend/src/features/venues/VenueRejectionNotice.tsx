import { useMutation, useQueryClient } from '@tanstack/react-query';

import { getApiErrorMessage } from '../../api/api-client';
import type { Venue } from '../../api/api-types';
import { resubmitVenue } from '../../api/venues-api';
import { Button } from '../../components/Button';
import { ErrorMessage } from '../../components/ErrorMessage';
import { MY_VENUES_KEY } from './venue-query-keys';

/**
 * A rejected venue: the admin's reason, and the button that sends it back for review once the
 * owner has fixed it. Resubmitting is the owner's call (the fix may be photos or courts, not the
 * details form), so saving an edit never resubmits by itself.
 */
export function VenueRejectionNotice({ venue }: { venue: Venue }) {
  const queryClient = useQueryClient();
  const resubmit = useMutation({
    mutationFn: () => resubmitVenue(venue.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: MY_VENUES_KEY }),
  });

  return (
    <div role="status" className="space-y-3 rounded-2xl border border-danger/30 bg-danger-soft p-4">
      <div>
        <p className="font-semibold text-danger">Not approved yet</p>
        {venue.rejectionReason && (
          <p className="mt-1 text-sm text-ink">Admin's note: {venue.rejectionReason}</p>
        )}
        <p className="mt-1 text-sm text-ink">
          Fix the points above, then submit the venue for review again.
        </p>
      </div>
      {resubmit.error && <ErrorMessage message={getApiErrorMessage(resubmit.error)} />}
      <Button onClick={() => resubmit.mutate()} disabled={resubmit.isPending}>
        {resubmit.isPending ? 'Submitting…' : 'Submit for review again'}
      </Button>
    </div>
  );
}
