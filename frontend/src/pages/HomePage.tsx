import { type FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router';

import { VenueGrid } from '../features/venues/VenueGrid';
import { VenueGridSkeleton } from '../features/venues/VenueGridSkeleton';
import { usePublicVenues } from '../hooks/usePublicVenues';

const POPULAR_AREAS = ['Baneshwor', 'Lalitpur', 'Bhaktapur', 'Kalanki', 'Thamel', 'Koteshwor'];
const NEWEST_VENUES_COUNT = 3;

/** The landing page: search, quick links by area, and the newest venues. */
export function HomePage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const newest = usePublicVenues({ sort: 'newest', limit: NEWEST_VENUES_COUNT });

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = search.trim();
    navigate(trimmed ? `/venues?${new URLSearchParams({ search: trimmed })}` : '/venues');
  }

  return (
    <div className="space-y-12">
      <title>KhelSlot · Book futsal courts in Kathmandu</title>

      <section className="rounded-2xl bg-gradient-to-br from-emerald-700 to-emerald-900 px-6 py-12 text-white sm:px-10 sm:py-16">
        <h1 className="max-w-xl text-3xl font-bold sm:text-4xl">
          Book a futsal court in the valley, in a minute.
        </h1>
        <p className="mt-3 max-w-xl text-emerald-100">
          Compare venues in Kathmandu, Lalitpur and Bhaktapur, see prices, and pick your slot.
        </p>
        <form onSubmit={handleSearch} className="mt-6 flex max-w-xl flex-col gap-2 sm:flex-row">
          <label htmlFor="home-search" className="sr-only">
            Search venues
          </label>
          <input
            id="home-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Venue name, area or street"
            className="w-full rounded-md bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-white/60 focus:outline-none"
          />
          <button
            type="submit"
            className="shrink-0 rounded-md bg-white px-4 py-2 text-sm font-medium text-emerald-800 hover:bg-emerald-50 focus:ring-2 focus:ring-white/60 focus:outline-none"
          >
            Find venues
          </button>
        </form>
        <ul className="mt-6 flex flex-wrap gap-2" aria-label="Popular areas">
          {POPULAR_AREAS.map((area) => (
            <li key={area}>
              <Link
                to={`/venues?area=${encodeURIComponent(area)}`}
                className="rounded-full border border-white/40 px-3 py-1 text-sm hover:bg-white/10"
              >
                {area}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-4">
        <div className="flex items-end justify-between gap-2">
          <h2 className="text-xl font-semibold text-slate-900">Newest venues</h2>
          <Link to="/venues" className="text-sm text-emerald-700 hover:underline">
            See all venues ›
          </Link>
        </div>
        {newest.isPending && <VenueGridSkeleton count={NEWEST_VENUES_COUNT} />}
        {newest.error && (
          <p className="text-slate-600">
            Venues can't be loaded right now. Please try again later.
          </p>
        )}
        {newest.data && <VenueGrid venues={newest.data.venues} />}
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-6 sm:flex sm:items-center sm:justify-between">
        <div>
          <h2 className="font-semibold text-slate-900">Own a futsal venue?</h2>
          <p className="text-slate-600">
            List your courts, set your prices and take bookings online.
          </p>
        </div>
        <Link
          to="/register"
          className="mt-3 inline-block rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 sm:mt-0"
        >
          List your venue
        </Link>
      </section>
    </div>
  );
}
