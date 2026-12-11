import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { getApiErrorMessage } from '../../api/api-client';
import type { Court } from '../../api/api-types';
import { deleteCourt, updateCourt } from '../../api/courts-api';
import { Button } from '../../components/Button';
import { ErrorMessage } from '../../components/ErrorMessage';
import { MY_VENUES_KEY } from '../venues/venue-query-keys';
import { COURT_TYPE_OPTIONS } from './court-options';
import type { CourtFormValues } from './court-schemas';
import { CourtForm } from './CourtForm';
import { CourtScheduleEditor } from './CourtScheduleEditor';

type Panel = 'none' | 'details' | 'schedule';

/** One court: summary line, plus panels to edit its details or its weekly schedule. */
export function CourtCard({ court }: { court: Court }) {
  const queryClient = useQueryClient();
  // A court without hours can't be booked yet, so open the schedule straight away.
  const [openPanel, setOpenPanel] = useState<Panel>(
    court.operatingHours.length === 0 ? 'schedule' : 'none',
  );
  const refreshVenues = () => queryClient.invalidateQueries({ queryKey: MY_VENUES_KEY });

  const activation = useMutation({
    mutationFn: () => updateCourt(court.id, { isActive: !court.isActive }),
    onSuccess: refreshVenues,
  });
  const removal = useMutation({
    mutationFn: () => deleteCourt(court.id),
    onSuccess: refreshVenues,
  });

  async function handleSaveDetails(values: CourtFormValues) {
    await updateCourt(court.id, {
      ...values,
      slotDurationMinutes: Number(values.slotDurationMinutes),
    });
    await refreshVenues();
    setOpenPanel('none');
  }

  function handleDelete() {
    if (window.confirm(`Delete ${court.name}? This cannot be undone.`)) removal.mutate();
  }

  const togglePanel = (panel: Panel) =>
    setOpenPanel((current) => (current === panel ? 'none' : panel));
  const typeLabel = COURT_TYPE_OPTIONS.find((option) => option.value === court.type)?.label;
  const error = activation.error ?? removal.error;

  return (
    <article className="rounded-2xl border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold text-ink">
            {court.name}{' '}
            {!court.isActive && (
              <span className="ml-1 rounded-full bg-booked px-2 py-0.5 text-xs font-medium text-ink">
                Inactive
              </span>
            )}
          </h3>
          <p className="text-sm text-muted">
            {typeLabel} · {court.surface} · {court.slotDurationMinutes}-minute slots
            {court.operatingHours.length === 0 && (
              <span className="text-warning-ink"> · no schedule yet</span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => togglePanel('schedule')}>
            Hours & prices
          </Button>
          <Button variant="outline" onClick={() => togglePanel('details')}>
            Edit
          </Button>
          <Button
            variant="outline"
            onClick={() => activation.mutate()}
            disabled={activation.isPending}
          >
            {court.isActive ? 'Deactivate' : 'Activate'}
          </Button>
          <Button variant="danger" onClick={handleDelete} disabled={removal.isPending}>
            Delete
          </Button>
        </div>
      </div>

      {error && (
        <div className="mt-3">
          <ErrorMessage message={getApiErrorMessage(error)} />
        </div>
      )}

      {openPanel === 'details' && (
        <div className="mt-4 border-t border-border pt-4">
          <CourtForm
            defaultValues={{
              name: court.name,
              type: court.type,
              surface: court.surface,
              slotDurationMinutes: String(
                court.slotDurationMinutes,
              ) as CourtFormValues['slotDurationMinutes'],
            }}
            submitLabel="Save court"
            onSubmit={handleSaveDetails}
            onCancel={() => setOpenPanel('none')}
          />
        </div>
      )}

      {openPanel === 'schedule' && (
        <div className="mt-4 border-t border-border pt-4">
          <CourtScheduleEditor court={court} />
        </div>
      )}
    </article>
  );
}
