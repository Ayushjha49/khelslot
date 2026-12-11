import { useQueryClient } from '@tanstack/react-query';
import { Link, useParams, useSearchParams } from 'react-router';

import { getApiErrorMessage } from '../api/api-client';
import { updateVenue } from '../api/venues-api';
import { ErrorMessage } from '../components/ErrorMessage';
import { VenueCourtsSection } from '../features/courts/VenueCourtsSection';
import { VenueDangerZone } from '../features/venues/VenueDangerZone';
import { VenueDetailsForm } from '../features/venues/VenueDetailsForm';
import { VenuePhotosSection } from '../features/venues/VenuePhotosSection';
import { VenueRejectionNotice } from '../features/venues/VenueRejectionNotice';
import { VenueSetupSteps } from '../features/venues/VenueSetupSteps';
import { VenueStatusBadges } from '../features/venues/VenueStatusBadges';
import { MY_VENUES_KEY } from '../features/venues/venue-query-keys';
import type { VenueFormValues } from '../features/venues/venue-schemas';
import { isVenueTab, VENUE_TABS, type VenueTab } from '../features/venues/venue-tabs';
import { useMyVenue } from '../hooks/useMyVenue';
import { buttonClass, TEXT_LINK_CLASS } from '../components/ui-classes';

/**
 * Edit one venue, one tab at a time. The tab lives in the URL (?tab=courts), so reload and the
 * back button work. `?setup=1` (right after creating a venue) shows the steps and a Next button.
 */
export function ManageVenuePage() {
  const { venueId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { data: venue, isPending, error } = useMyVenue(venueId);

  const tabParam = searchParams.get('tab');
  const currentTab: VenueTab = isVenueTab(tabParam) ? tabParam : 'details';
  const isSetup = searchParams.get('setup') === '1';
  const currentIndex = VENUE_TABS.findIndex((tab) => tab.id === currentTab);
  const nextTab = VENUE_TABS[currentIndex + 1];

  function goToTab(tab: VenueTab) {
    setSearchParams(isSetup ? { tab, setup: '1' } : { tab });
  }

  async function handleSaveDetails(values: VenueFormValues) {
    await updateVenue(venueId, values);
    await queryClient.invalidateQueries({ queryKey: MY_VENUES_KEY });
  }

  if (isPending) return <p className="text-muted">Loading venue…</p>;
  if (error) return <ErrorMessage message={getApiErrorMessage(error)} />;

  return (
    <div className="max-w-3xl space-y-6">
      <title>Manage venue · KhelSlot</title>
      <div className="space-y-2">
        <Link to="/owner" className="text-sm text-accent-ink hover:underline">
          ← My venues
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold text-ink">{venue.name}</h1>
          <VenueStatusBadges status={venue.status} isActive={venue.isActive} />
        </div>
        {!isSetup && (
          <div className="flex gap-4 text-sm">
            <Link to={`/owner/venues/${venue.id}/calendar`} className={TEXT_LINK_CLASS}>
              Calendar
            </Link>
            <Link to={`/owner/venues/${venue.id}/dashboard`} className={TEXT_LINK_CLASS}>
              Dashboard
            </Link>
            <Link to={`/owner/venues/${venue.id}/reviews`} className={TEXT_LINK_CLASS}>
              Reviews
            </Link>
          </div>
        )}
        {venue.status === 'PENDING_APPROVAL' && (
          <p className="text-sm text-muted">
            An admin will review this venue. It appears to players once it's approved.
          </p>
        )}
        {venue.status === 'REJECTED' && <VenueRejectionNotice venue={venue} />}
      </div>

      {isSetup ? (
        <VenueSetupSteps currentTab={currentTab} />
      ) : (
        <nav className="flex gap-1 border-b border-border">
          {VENUE_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => goToTab(tab.id)}
              aria-current={tab.id === currentTab ? 'page' : undefined}
              className={`-mb-px border-b-2 px-3 py-2 text-sm ${
                tab.id === currentTab
                  ? 'border-accent-ink font-semibold text-accent-ink'
                  : 'border-transparent text-muted hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      )}

      {currentTab === 'details' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-border bg-surface p-6">
            <VenueDetailsForm
              // A new key after each save remounts the form with the saved values as defaults.
              key={venue.updatedAt}
              defaultValues={{
                name: venue.name,
                description: venue.description,
                area: venue.area as VenueFormValues['area'],
                city: venue.city as VenueFormValues['city'],
                address: venue.address,
                phone: venue.phone,
                amenities: venue.amenities as VenueFormValues['amenities'],
              }}
              submitLabel="Save details"
              onSubmit={handleSaveDetails}
            />
          </div>
          {!isSetup && <VenueDangerZone venue={venue} />}
        </div>
      )}
      {currentTab === 'photos' && <VenuePhotosSection venue={venue} />}
      {currentTab === 'courts' && <VenueCourtsSection venue={venue} />}

      {isSetup && (
        <div className="flex justify-end border-t border-border pt-4">
          {nextTab ? (
            <button
              type="button"
              onClick={() => goToTab(nextTab.id)}
              className={buttonClass('primary')}
            >
              Next: {nextTab.label}
            </button>
          ) : (
            <Link to={`/owner/venues/${venue.id}`} className={buttonClass('primary')}>
              Finish setup
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
