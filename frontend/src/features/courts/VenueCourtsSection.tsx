import { useQueryClient } from '@tanstack/react-query';

import type { VenueWithCourts } from '../../api/api-types';
import { createCourt } from '../../api/courts-api';
import { MY_VENUES_KEY } from '../venues/venue-query-keys';
import type { CourtFormValues } from './court-schemas';
import { CourtCard } from './CourtCard';
import { CourtForm } from './CourtForm';

/** All courts of a venue, each with its schedule, plus a form to add another. */
export function VenueCourtsSection({ venue }: { venue: VenueWithCourts }) {
  const queryClient = useQueryClient();

  async function handleAddCourt(values: CourtFormValues) {
    await createCourt(venue.id, {
      ...values,
      slotDurationMinutes: Number(values.slotDurationMinutes),
    });
    await queryClient.invalidateQueries({ queryKey: MY_VENUES_KEY });
  }

  return (
    <div className="space-y-4">
      {venue.courts.length === 0 && (
        <p className="text-slate-600">No courts yet. Add your first court below.</p>
      )}
      {venue.courts.map((court) => (
        <CourtCard key={court.id} court={court} />
      ))}

      <section className="rounded-lg border border-dashed border-slate-300 bg-white p-4">
        <h3 className="mb-3 font-semibold text-slate-900">Add a court</h3>
        <CourtForm submitLabel="Add court" onSubmit={handleAddCourt} />
      </section>
    </div>
  );
}
