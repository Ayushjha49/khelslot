/** Grey placeholder shaped like a VenueCard, shown while the list loads (less jumpy than a spinner). */
export function VenueCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="animate-pulse overflow-hidden rounded-2xl border border-border bg-surface"
    >
      <div className="aspect-video w-full bg-booked" />
      <div className="space-y-3 p-4">
        <div className="h-4 w-2/3 rounded bg-booked" />
        <div className="h-3 w-1/2 rounded bg-booked" />
        <div className="h-3 w-1/3 rounded bg-booked" />
      </div>
    </div>
  );
}
