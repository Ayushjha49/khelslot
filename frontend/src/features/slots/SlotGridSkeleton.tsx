export function SlotGridSkeleton() {
  return (
    <ul
      className="grid animate-pulse grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4"
      role="status"
      aria-label="Loading slots"
    >
      {Array.from({ length: 8 }, (_, index) => (
        <li key={index} className="h-[76px] rounded-xl bg-booked" />
      ))}
    </ul>
  );
}
