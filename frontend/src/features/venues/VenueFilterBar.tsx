import { SelectField } from '../../components/SelectField';
import {
  PRICE_OPTIONS,
  VENUE_SORT_OPTIONS,
  type VenueFilters,
  type VenueSort,
} from './venue-filters';
import { VENUE_AREAS } from './venue-options';
import { VenueSearchInput } from './VenueSearchInput';

type VenueFilterBarProps = {
  filters: VenueFilters;
  /** Called with only the fields that changed. */
  onChange: (changes: Partial<VenueFilters>) => void;
};

const AREA_OPTIONS = [
  { value: '', label: 'All areas' },
  ...VENUE_AREAS.map((area) => ({ value: area, label: area })),
];
const PRICE_SELECT_OPTIONS = [{ value: '', label: 'Any' }, ...PRICE_OPTIONS];

function toPrice(value: string): number | null {
  return value === '' ? null : Number(value);
}

/** Search, area, price range and sort. Stacks on phones, one row on wide screens. */
export function VenueFilterBar({ filters, onChange }: VenueFilterBarProps) {
  return (
    <div className="grid gap-3 rounded-2xl border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1.3fr]">
      <div className="sm:col-span-2 lg:col-span-1">
        <VenueSearchInput value={filters.search} onSearch={(search) => onChange({ search })} />
      </div>
      <SelectField
        label="Area"
        options={AREA_OPTIONS}
        value={filters.area}
        onChange={(event) => onChange({ area: event.target.value })}
      />
      <SelectField
        label="Min price /hr"
        options={PRICE_SELECT_OPTIONS}
        value={filters.minPrice === null ? '' : String(filters.minPrice)}
        onChange={(event) => onChange({ minPrice: toPrice(event.target.value) })}
      />
      <SelectField
        label="Max price /hr"
        options={PRICE_SELECT_OPTIONS}
        value={filters.maxPrice === null ? '' : String(filters.maxPrice)}
        onChange={(event) => onChange({ maxPrice: toPrice(event.target.value) })}
      />
      <SelectField
        label="Sort by"
        options={VENUE_SORT_OPTIONS}
        value={filters.sort}
        onChange={(event) => onChange({ sort: event.target.value as VenueSort })}
      />
    </div>
  );
}
