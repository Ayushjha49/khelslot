import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';

import { createVenue } from '../api/venues-api';
import { VenueDetailsForm } from '../features/venues/VenueDetailsForm';
import { VenueSetupSteps } from '../features/venues/VenueSetupSteps';
import { MY_VENUES_KEY } from '../features/venues/venue-query-keys';
import type { VenueFormValues } from '../features/venues/venue-schemas';

/**
 * Step 1 of adding a venue. The venue is saved right here (as PENDING_APPROVAL, so never public),
 * and the next steps edit it. A page reload never loses work, and the edit pages reuse the steps.
 */
export function NewVenuePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  async function handleCreate(values: VenueFormValues) {
    const venue = await createVenue(values);
    await queryClient.invalidateQueries({ queryKey: MY_VENUES_KEY });
    navigate(`/owner/venues/${venue.id}?tab=photos&setup=1`);
  }

  return (
    <div className="max-w-2xl space-y-6">
      <title>Add a venue · KhelSlot</title>
      <h1 className="text-2xl font-bold text-ink">Add a venue</h1>
      <VenueSetupSteps currentTab="details" />
      <div className="rounded-2xl border border-border bg-surface p-6">
        <VenueDetailsForm submitLabel="Save and continue" onSubmit={handleCreate} />
      </div>
    </div>
  );
}
