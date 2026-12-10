export function SlotGridSkeleton() {
  return (
    <ul
      className="grid animate-pulse grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4"
      role="status"
      aria-label="Loading slots"
    >
      {Array.from({ length: 8 }, (_, index) => (
        <li key={index} className="h-[4.25rem] rounded-md bg-slate-200" />
      ))}
    </ul>
  );
}
