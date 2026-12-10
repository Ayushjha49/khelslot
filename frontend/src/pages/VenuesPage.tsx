import { useSearchParams } from 'react-router';

import { getApiErrorMessage } from '../api/api-client';
import { Button } from '../components/Button';
import { Eyebrow } from '../components/Eyebrow';
import { ErrorMessage } from '../components/ErrorMessage';
import { Pagination } from '../components/Pagination';
import {
  hasActiveFilters,
  parseVenueFilters,
  toApiQuery,
  toSearchParams,
  VENUES_PAGE_SIZE,
  type VenueFilters,
} from '../features/venues/venue-filters';
import { VenueFilterBar } from '../features/venues/VenueFilterBar';
import { VenueGrid } from '../features/venues/VenueGrid';
import { VenueGridSkeleton } from '../features/venues/VenueGridSkeleton';
import { usePublicVenues } from '../hooks/usePublicVenues';
import { formatLongDate } from '../lib/kathmandu-date';

/** /venues: the public list. The URL is the single source of truth for the filters. */
export function VenuesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = parseVenueFilters(searchParams);
  const { data, isPending, isPlaceholderData, error, refetch } = usePublicVenues(
    toApiQuery(filters),
  );

  function handleFilterChange(changes: Partial<VenueFilters>) {
    // A new filter means new results: start again from page 1.
    // `replace` for typed searches: each pause in typing shouldn't add a Back-button step.
    setSearchParams(toSearchParams({ ...filters, ...changes, page: 1 }), {
      replace: 'search' in changes,
    });
  }

  function handlePageChange(page: number) {
    setSearchParams(toSearchParams({ ...filters, page }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleClearFilters() {
    setSearchParams(
      toSearchParams({ ...filters, search: '', area: '', minPrice: null, maxPrice: null, page: 1 }),
    );
  }

  const total = data?.pagination.total ?? 0;

  return (
    <div className="space-y-6">
      <title>Futsal venues · KhelSlot</title>
      <div className="space-y-2">
        <Eyebrow>Kathmandu valley</Eyebrow>
        <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">Futsal venues</h1>
        <p className="text-muted">
          {filters.date
            ? `Pick a venue to see its free slots on ${formatLongDate(filters.date)}.`
            : 'Find a court near you and check its prices.'}
        </p>
      </div>

      <VenueFilterBar filters={filters} onChange={handleFilterChange} />

      {isPending && <VenueGridSkeleton count={6} />}

      {error && !data && (
        <div className="space-y-3">
          <ErrorMessage message={getApiErrorMessage(error)} />
          <Button variant="outline" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      )}

      {data && total === 0 && (
        <div className="rounded-2xl border border-dashed border-border bg-surface p-8 text-center">
          <p className="font-medium text-ink">No venues match these filters.</p>
          {hasActiveFilters(filters) && (
            <Button variant="outline" className="mt-3" onClick={handleClearFilters}>
              Clear filters
            </Button>
          )}
        </div>
      )}

      {data && total > 0 && (
        // Dimmed while the next page or filter loads (the old results stay visible meanwhile).
        <div className={`space-y-6 transition-opacity ${isPlaceholderData ? 'opacity-60' : ''}`}>
          <p className="text-sm text-muted" aria-live="polite">
            {total} {total === 1 ? 'venue' : 'venues'}
            {data.pagination.totalPages > 1 &&
              ` · showing ${(data.pagination.page - 1) * VENUES_PAGE_SIZE + 1}–${
                (data.pagination.page - 1) * VENUES_PAGE_SIZE + data.venues.length
              }`}
          </p>
          {data.venues.length > 0 ? (
            <VenueGrid venues={data.venues} date={filters.date} />
          ) : (
            // A page number past the end (e.g. an old link after venues were removed).
            <p className="text-muted">This page is empty.</p>
          )}
          <Pagination
            page={filters.page}
            totalPages={data.pagination.totalPages}
            onPageChange={handlePageChange}
          />
        </div>
      )}
    </div>
  );
}
