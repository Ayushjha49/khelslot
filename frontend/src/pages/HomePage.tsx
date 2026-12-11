import { type FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router';

import { Card } from '../components/Card';
import { Eyebrow } from '../components/Eyebrow';
import { PitchGraphic } from '../components/PitchGraphic';
import {
  buttonClass,
  FIELD_CLASS,
  FIELD_LABEL_CLASS,
  TEXT_LINK_CLASS,
} from '../components/ui-classes';
import { getBookableDates } from '../features/slots/slot-window';
import { VenueGrid } from '../features/venues/VenueGrid';
import { VenueGridSkeleton } from '../features/venues/VenueGridSkeleton';
import { VENUE_AREAS } from '../features/venues/venue-options';
import { usePublicVenues } from '../hooks/usePublicVenues';
import { formatDateChip } from '../lib/kathmandu-date';

const TOP_RATED_VENUES_COUNT = 3;

/** "Today", "Tomorrow", then "Mon, Dec 14": labels for the date select. */
function formatDateOption(date: string, index: number): string {
  if (index === 0) return 'Today';
  if (index === 1) return 'Tomorrow';
  const { weekday, dayMonth } = formatDateChip(date);
  return `${weekday}, ${dayMonth}`;
}

/** The landing page: hero with an area + date search, then the top-rated venues. */
export function HomePage() {
  const navigate = useNavigate();
  const dates = getBookableDates();
  const [area, setArea] = useState('');
  const [date, setDate] = useState(dates[0]!);
  // `rating` sorts by average stars, then review count; unrated venues come last (venues service).
  const topRated = usePublicVenues({ sort: 'rating', limit: TOP_RATED_VENUES_COUNT });

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // The area filters the list; the date rides along so venue cards open that day's slots.
    const params = new URLSearchParams({ date });
    if (area) params.set('area', area);
    navigate(`/venues?${params}`);
  }

  return (
    <div className="space-y-16">
      <title>KhelSlot · Book futsal courts in Kathmandu</title>

      <section className="grid items-center gap-10 lg:grid-cols-2">
        <div className="space-y-5">
          <Eyebrow>Night futsal · Kathmandu valley</Eyebrow>
          <h1 className="text-4xl leading-[1.05] font-bold tracking-[-0.02em] text-ink sm:text-5xl lg:text-6xl">
            Find a court. Hold your slot. Play tonight.
          </h1>
          <p className="max-w-lg text-lg text-muted">
            Live availability and prices for futsal venues in Kathmandu, Lalitpur and Bhaktapur.
            Hold a slot for 10 minutes while you pay.
          </p>

          <Card className="p-4 sm:p-5">
            <form
              onSubmit={handleSearch}
              className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
            >
              <div>
                <label htmlFor="home-area" className={FIELD_LABEL_CLASS}>
                  Area
                </label>
                <select
                  id="home-area"
                  value={area}
                  onChange={(event) => setArea(event.target.value)}
                  className={FIELD_CLASS}
                >
                  <option value="">Anywhere</option>
                  {VENUE_AREAS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="home-date" className={FIELD_LABEL_CLASS}>
                  Date
                </label>
                {/* A select, not a calendar: only the 14 days that can be booked are offered. */}
                <select
                  id="home-date"
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                  className={FIELD_CLASS}
                >
                  {dates.map((option, index) => (
                    <option key={option} value={option}>
                      {formatDateOption(option, index)}
                    </option>
                  ))}
                </select>
              </div>
              <button type="submit" className={buttonClass('primary', 'py-3')}>
                Find courts
              </button>
            </form>
          </Card>
        </div>

        {/* An illustration of the product, not a working control: hidden from screen readers. */}
        <div className="relative" aria-hidden="true">
          <PitchGraphic className="aspect-[20/13] w-full rounded-3xl" />
          <Card
            isFloating
            className="absolute right-4 bottom-4 left-4 space-y-3 p-4 sm:right-8 sm:bottom-8 sm:left-auto sm:w-80"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-display font-bold text-ink">Court A · Baneshwor</p>
                <p className="text-sm text-muted">Today · 6:00 PM – 7:00 PM</p>
              </div>
              <p className="font-semibold whitespace-nowrap text-ink">Rs. 1,600</p>
            </div>
            <span className={buttonClass('primary', 'w-full')}>Hold for 10 min</span>
          </Card>
        </div>
      </section>

      <section className="space-y-5">
        <div className="flex items-end justify-between gap-2">
          <div className="space-y-1">
            <Eyebrow>Players’ favourites</Eyebrow>
            <h2 className="text-2xl font-bold tracking-tight text-ink">Top rated courts</h2>
          </div>
          <Link to="/venues" className={`text-sm ${TEXT_LINK_CLASS}`}>
            See all venues ›
          </Link>
        </div>
        {topRated.isPending && <VenueGridSkeleton count={TOP_RATED_VENUES_COUNT} />}
        {topRated.error && (
          <p className="text-muted">Venues can't be loaded right now. Please try again later.</p>
        )}
        {topRated.data && <VenueGrid venues={topRated.data.venues} />}
      </section>

      <Card className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-ink">Own a futsal venue?</h2>
          <p className="text-muted">List your courts, set your prices and take bookings online.</p>
        </div>
        <Link to="/register" className={buttonClass('secondary', 'shrink-0')}>
          List your venue
        </Link>
      </Card>
    </div>
  );
}
