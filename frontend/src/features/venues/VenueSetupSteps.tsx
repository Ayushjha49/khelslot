import { VENUE_TABS, type VenueTab } from './venue-tabs';

/** "1 Details → 2 Photos → 3 Courts" progress indicator for a venue being set up. */
export function VenueSetupSteps({ currentTab }: { currentTab: VenueTab }) {
  const currentIndex = VENUE_TABS.findIndex((tab) => tab.id === currentTab);

  return (
    <ol className="flex flex-wrap gap-4 text-sm">
      {VENUE_TABS.map((tab, index) => {
        const isDone = index < currentIndex;
        const isCurrent = index === currentIndex;
        return (
          <li
            key={tab.id}
            aria-current={isCurrent ? 'step' : undefined}
            className={
              isCurrent
                ? 'font-semibold text-emerald-700'
                : isDone
                  ? 'text-slate-700'
                  : 'text-slate-400'
            }
          >
            {isDone ? '✓' : index + 1}. {tab.label}
          </li>
        );
      })}
    </ol>
  );
}
