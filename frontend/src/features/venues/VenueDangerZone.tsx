import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';

import { getApiErrorMessage } from '../../api/api-client';
import type { Venue } from '../../api/api-types';
import { deleteVenue, setVenueActive } from '../../api/venues-api';
import { Button } from '../../components/Button';
import { ErrorMessage } from '../../components/ErrorMessage';
import { MY_VENUES_KEY } from './venue-query-keys';

/** Deactivate/reactivate and delete: the actions that need a confirmation. */
export function VenueDangerZone({ venue }: { venue: Venue }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const activation = useMutation({
    mutationFn: (isActive: boolean) => setVenueActive(venue.id, isActive),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: MY_VENUES_KEY }),
  });

  const removal = useMutation({
    mutationFn: () => deleteVenue(venue.id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: MY_VENUES_KEY });
      navigate('/owner', { replace: true });
    },
  });

  function handleToggleActive() {
    const question = venue.isActive
      ? `Deactivate ${venue.name}? It will be hidden from players and take no new bookings. ` +
        'Bookings already made stay valid.'
      : `Reactivate ${venue.name}?`;
    if (window.confirm(question)) activation.mutate(!venue.isActive);
  }

  function handleDelete() {
    if (window.confirm(`Delete ${venue.name} and all its courts? This cannot be undone.`)) {
      removal.mutate();
    }
  }

  const error = activation.error ?? removal.error;

  return (
    <section className="space-y-4 rounded-lg border border-red-200 bg-white p-4">
      <h2 className="font-semibold text-slate-900">Danger zone</h2>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">
          {venue.isActive
            ? 'Temporarily hide this venue from players. You can switch it back on any time.'
            : 'This venue is hidden from players and takes no new bookings.'}
        </p>
        <Button variant="secondary" onClick={handleToggleActive} disabled={activation.isPending}>
          {venue.isActive ? 'Deactivate venue' : 'Reactivate venue'}
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">
          Only possible while it has no bookings. Otherwise, deactivate it.
        </p>
        <Button variant="danger" onClick={handleDelete} disabled={removal.isPending}>
          Delete venue
        </Button>
      </div>

      {error && <ErrorMessage message={getApiErrorMessage(error)} />}
    </section>
  );
}
