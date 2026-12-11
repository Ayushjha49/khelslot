import { Link, useParams } from 'react-router';

import { getApiErrorMessage } from '../api/api-client';
import type { VenueDashboardStats } from '../api/api-types';
import { buttonClass, TEXT_LINK_CLASS } from '../components/ui-classes';
import { ErrorMessage } from '../components/ErrorMessage';
import { BarChartCard } from '../features/stats/BarChartCard';
import type { BarChartRow } from '../features/stats/bar-chart-row';
import { StatTile } from '../features/stats/StatTile';
import { useMyVenue } from '../hooks/useMyVenue';
import { useVenueStats } from '../hooks/useVenueStats';
import { formatHourOfDay } from '../lib/hour-of-day';
import { formatDateChip, formatLongDate } from '../lib/kathmandu-date';
import { formatRupees } from '../lib/money';

// The hour chart always shows at least the usual opening hours, widened if bookings fall outside.
const DEFAULT_FIRST_HOUR = 6;
const DEFAULT_LAST_HOUR = 21;

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** Axis labels in rupees, thousands shortened ("3.6k"); the chart's description says "rupees". */
function formatRupeesAxis(paisa: number): string {
  const rupees = paisa / 100;
  return rupees >= 1000 ? `${Math.round(rupees / 100) / 10}k` : String(rupees);
}

/** The owner's numbers for one venue: revenue, bookings, occupancy, busy hours, two charts. */
export function VenueDashboardPage() {
  const { venueId = '' } = useParams();
  const { data: venue } = useMyVenue(venueId);
  const { data: stats, isPending, error } = useVenueStats(venueId);

  if (isPending) return <p className="text-muted">Loading dashboard…</p>;
  if (error) return <ErrorMessage message={getApiErrorMessage(error)} />;

  const { revenue, bookings, occupancy } = stats;
  const busiest = stats.busiestHours
    .map((row) => `${formatHourOfDay(row.hour)} (${row.bookings})`)
    .join(', ');

  return (
    <div className="space-y-6">
      <title>Dashboard · KhelSlot</title>
      <div className="space-y-2">
        <Link to="/owner" className="text-sm text-accent-ink hover:underline">
          ← My venues
        </Link>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-2xl font-bold text-ink">{venue?.name ?? 'Venue'}: dashboard</h1>
          <div className="flex items-center gap-4 text-sm">
            <Link to={`/owner/venues/${venueId}`} className={TEXT_LINK_CLASS}>
              Edit venue
            </Link>
            <Link to={`/owner/venues/${venueId}/reviews`} className={TEXT_LINK_CLASS}>
              Reviews
            </Link>
            <Link to={`/owner/venues/${venueId}/calendar`} className={buttonClass('primary')}>
              Open calendar
            </Link>
          </div>
        </div>
        <p className="text-sm text-muted">
          Up to today, {formatLongDate(stats.today)}. Counted by the day a booking is played.
          Revenue includes walk-ins paid at the desk; a walk-in no-show earns nothing.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="Revenue today"
          value={formatRupees(revenue.todayPaisa)}
          detail={plural(bookings.today, 'booking')}
        />
        <StatTile
          label="Last 7 days"
          value={formatRupees(revenue.last7DaysPaisa)}
          detail={plural(bookings.last7Days, 'booking')}
        />
        <StatTile
          label="Last 30 days"
          value={formatRupees(revenue.last30DaysPaisa)}
          detail={plural(bookings.last30Days, 'booking')}
        />
        <StatTile
          label="Occupancy, 30 days"
          value={`${occupancy.last30DaysPercent}%`}
          detail={`${Math.round(occupancy.bookedMinutes / 60)} of ${Math.round(occupancy.openMinutes / 60)} open hours booked`}
        />
      </div>
      <p className="text-sm text-muted">
        <span className="font-medium text-ink">
          {plural(bookings.upcoming, 'upcoming booking')}
        </span>
        {busiest && (
          <>
            {' · '}Busiest hours: <span className="font-medium text-ink">{busiest}</span>
          </>
        )}
      </p>

      <div className="grid gap-6 lg:grid-cols-2">
        <BarChartCard
          title="Revenue, last 30 days"
          description="Rupees per day, by when the booking is played."
          rows={toRevenueRows(stats)}
          formatValueAxis={formatRupeesAxis}
          table={<RevenueTable stats={stats} />}
        />
        <BarChartCard
          title="Bookings by hour of day"
          description="Last 30 days, by start time (Kathmandu)."
          rows={toHourRows(stats)}
          formatValueAxis={(value) => String(value)}
          table={<HourTable stats={stats} />}
        />
      </div>
    </div>
  );
}

function toRevenueRows(stats: VenueDashboardStats): BarChartRow[] {
  return stats.daily.map((day) => ({
    label: formatDateChip(day.date).dayMonth,
    value: day.revenuePaisa,
    tooltipTitle: formatLongDate(day.date),
    tooltipValue: `${formatRupees(day.revenuePaisa)} · ${plural(day.bookings, 'booking')}`,
  }));
}

/** The hours worth showing: the usual opening hours, widened to any hour that had bookings. */
function getHourRange(stats: VenueDashboardStats) {
  const bookedHours = stats.hourly.filter((row) => row.bookings > 0).map((row) => row.hour);
  return stats.hourly.filter(
    (row) =>
      row.hour >= Math.min(DEFAULT_FIRST_HOUR, ...bookedHours) &&
      row.hour <= Math.max(DEFAULT_LAST_HOUR, ...bookedHours),
  );
}

function toHourRows(stats: VenueDashboardStats): BarChartRow[] {
  return getHourRange(stats).map((row) => ({
    label: formatHourOfDay(row.hour),
    value: row.bookings,
    tooltipTitle: `${formatHourOfDay(row.hour)} – ${formatHourOfDay((row.hour + 1) % 24)}`,
    tooltipValue: plural(row.bookings, 'booking'),
  }));
}

const TABLE_CLASS = 'w-full text-left text-sm';
const CELL_CLASS = 'border-b border-border py-1 pr-3';

function RevenueTable({ stats }: { stats: VenueDashboardStats }) {
  return (
    <table className={TABLE_CLASS}>
      <thead>
        <tr className="text-muted">
          <th className={CELL_CLASS}>Date</th>
          <th className={CELL_CLASS}>Bookings</th>
          <th className={CELL_CLASS}>Revenue</th>
        </tr>
      </thead>
      <tbody>
        {stats.daily.map((day) => (
          <tr key={day.date}>
            <td className={CELL_CLASS}>{formatLongDate(day.date)}</td>
            <td className={CELL_CLASS}>{day.bookings}</td>
            <td className={CELL_CLASS}>{formatRupees(day.revenuePaisa)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function HourTable({ stats }: { stats: VenueDashboardStats }) {
  return (
    <table className={TABLE_CLASS}>
      <thead>
        <tr className="text-muted">
          <th className={CELL_CLASS}>Starts at</th>
          <th className={CELL_CLASS}>Bookings</th>
        </tr>
      </thead>
      <tbody>
        {getHourRange(stats).map((row) => (
          <tr key={row.hour}>
            <td className={CELL_CLASS}>{formatHourOfDay(row.hour)}</td>
            <td className={CELL_CLASS}>{row.bookings}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
