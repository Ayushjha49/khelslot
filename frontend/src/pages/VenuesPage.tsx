import { useSearchParams } from 'react-router';

import { getApiErrorMessage } from '../api/api-client';
import { Button } from '../components/Button';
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
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Futsal venues</h1>
        <p className="text-slate-600">Find a court near you and check its prices.</p>
      </div>

      <VenueFilterBar filters={filters} onChange={handleFilterChange} />

      {isPending && <VenueGridSkeleton count={6} />}

      {error && !data && (
        <div className="space-y-3">
          <ErrorMessage message={getApiErrorMessage(error)} />
          <Button variant="secondary" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      )}

      {data && total === 0 && (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="font-medium text-slate-700">No venues match these filters.</p>
          {hasActiveFilters(filters) && (
            <Button variant="secondary" className="mt-3" onClick={handleClearFilters}>
              Clear filters
            </Button>
          )}
        </div>
      )}

      {data && total > 0 && (
        // Dimmed while the next page or filter loads (the old results stay visible meanwhile).
        <div className={`space-y-6 transition-opacity ${isPlaceholderData ? 'opacity-60' : ''}`}>
          <p className="text-sm text-slate-600" aria-live="polite">
            {total} {total === 1 ? 'venue' : 'venues'}
            {data.pagination.totalPages > 1 &&
              ` · showing ${(data.pagination.page - 1) * VENUES_PAGE_SIZE + 1}–${
                (data.pagination.page - 1) * VENUES_PAGE_SIZE + data.venues.length
              }`}
          </p>
          {data.venues.length > 0 ? (
            <VenueGrid venues={data.venues} />
          ) : (
            // A page number past the end (e.g. an old link after venues were removed).
            <p className="text-slate-600">This page is empty.</p>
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
