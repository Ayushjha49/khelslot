import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';

import { getApiErrorMessage } from '../../api/api-client';
import type { Court } from '../../api/api-types';
import { type CourtScheduleInput, replaceCourtSchedule } from '../../api/courts-api';
import { Button } from '../../components/Button';
import { ErrorMessage } from '../../components/ErrorMessage';
import { paisaToRupees, rupeesToPaisa } from '../../lib/money';
import { DAY_NAMES, formatMinuteOfDay, TIME_OPTIONS } from '../../lib/time-of-day';
import { MY_VENUES_KEY } from '../venues/venue-query-keys';
import { DEFAULT_PRICE_RUPEES, getDefaultDayHours } from './default-schedule';
import { type ScheduleFormValues, scheduleFormSchema } from './court-schemas';

const TIME_SELECT_OPTIONS = TIME_OPTIONS.map((minute) => ({
  value: String(minute),
  label: formatMinuteOfDay(minute),
}));

const PRICE_DAY_OPTIONS = [
  { value: 'all', label: 'Every day' },
  ...DAY_NAMES.map((day, index) => ({ value: String(index), label: day })),
];

/** The court's default day as form strings (selects hold strings). */
function getDefaultDayStrings(court: Court) {
  const { openMinute, closeMinute } = getDefaultDayHours(court.slotDurationMinutes);
  return { open: String(openMinute), close: String(closeMinute) };
}

function toFormValues(court: Court): ScheduleFormValues {
  const defaultDay = getDefaultDayStrings(court);
  if (court.operatingHours.length === 0) {
    return {
      days: DAY_NAMES.map(() => ({
        isOpen: true,
        openMinute: defaultDay.open,
        closeMinute: defaultDay.close,
      })),
      prices: [
        // One "Every day" price covering the whole default day: valid from the start.
        {
          day: 'all',
          startMinute: defaultDay.open,
          endMinute: defaultDay.close,
          priceRupees: DEFAULT_PRICE_RUPEES,
        },
      ],
    };
  }
  return {
    days: DAY_NAMES.map((_, dayOfWeek) => {
      const hours = court.operatingHours.find((row) => row.dayOfWeek === dayOfWeek);
      return hours
        ? {
            isOpen: true,
            openMinute: String(hours.openMinute),
            closeMinute: String(hours.closeMinute),
          }
        : { isOpen: false, openMinute: defaultDay.open, closeMinute: defaultDay.close };
    }),
    prices: court.pricingRules.map((rule) => ({
      day: rule.dayOfWeek === null ? 'all' : String(rule.dayOfWeek),
      startMinute: String(rule.startMinute),
      endMinute: String(rule.endMinute),
      priceRupees: String(paisaToRupees(rule.pricePaisa)),
    })),
  };
}

/** Form strings → the API's shape. Closed days are simply left out. Rupees → paisa here. */
function toScheduleInput(values: ScheduleFormValues): CourtScheduleInput {
  return {
    operatingHours: values.days.flatMap((day, dayOfWeek) =>
      day.isOpen
        ? [{ dayOfWeek, openMinute: Number(day.openMinute), closeMinute: Number(day.closeMinute) }]
        : [],
    ),
    pricingRules: values.prices.map((price) => ({
      dayOfWeek: price.day === 'all' ? null : Number(price.day),
      startMinute: Number(price.startMinute),
      endMinute: Number(price.endMinute),
      pricePaisa: rupeesToPaisa(Number(price.priceRupees)),
    })),
  };
}

const selectClass =
  'rounded-md border border-slate-300 bg-white px-2 py-1 text-sm focus:border-emerald-600 focus:outline-none';

export function CourtScheduleEditor({ court }: { court: Court }) {
  const queryClient = useQueryClient();
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<ScheduleFormValues>({
    resolver: zodResolver(scheduleFormSchema),
    defaultValues: toFormValues(court),
  });
  // useFieldArray manages a growing/shrinking list of rows; `id` is a stable React key per row.
  const { fields: priceRows, append, remove } = useFieldArray({ control, name: 'prices' });
  const days = useWatch({ control, name: 'days' });

  const save = useMutation({
    mutationFn: (values: ScheduleFormValues) =>
      replaceCourtSchedule(court.id, toScheduleInput(values)),
    onSuccess: async (savedCourt) => {
      reset(toFormValues(savedCourt));
      await queryClient.invalidateQueries({ queryKey: MY_VENUES_KEY });
    },
  });

  return (
    <form onSubmit={handleSubmit((values) => save.mutate(values))} noValidate className="space-y-6">
      <section>
        <h4 className="mb-2 text-sm font-semibold text-slate-800">Opening hours</h4>
        <div className="space-y-2">
          {DAY_NAMES.map((dayName, dayOfWeek) => (
            <div key={dayName} className="flex flex-wrap items-center gap-3 text-sm">
              <label className="flex w-32 items-center gap-2">
                <input type="checkbox" {...register(`days.${dayOfWeek}.isOpen`)} />
                {dayName}
              </label>
              {/* Hidden, not disabled: React Hook Form drops the values of disabled fields. */}
              {days[dayOfWeek]?.isOpen ? (
                <>
                  <select
                    aria-label={`${dayName} opens`}
                    className={selectClass}
                    {...register(`days.${dayOfWeek}.openMinute`)}
                  >
                    {TIME_SELECT_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <span className="text-slate-500">to</span>
                  <select
                    aria-label={`${dayName} closes`}
                    className={selectClass}
                    {...register(`days.${dayOfWeek}.closeMinute`)}
                  >
                    {TIME_SELECT_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </>
              ) : (
                <span className="text-slate-400">Closed</span>
              )}
            </div>
          ))}
        </div>
      </section>

      <section>
        <h4 className="mb-1 text-sm font-semibold text-slate-800">Prices per slot</h4>
        <p className="mb-2 text-xs text-slate-500">
          Every open hour needs exactly one price, and price changes must fall on a slot start (
          {court.slotDurationMinutes}-minute slots, counted from opening time). For weekend prices,
          add rules for those days instead of “Every day”.
        </p>
        <div className="space-y-2">
          {priceRows.map((row, index) => (
            <div key={row.id} className="flex flex-wrap items-center gap-2 text-sm">
              <select
                aria-label="Days"
                className={selectClass}
                {...register(`prices.${index}.day`)}
              >
                {PRICE_DAY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="From"
                className={selectClass}
                {...register(`prices.${index}.startMinute`)}
              >
                {TIME_SELECT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <span className="text-slate-500">to</span>
              <select
                aria-label="Until"
                className={selectClass}
                {...register(`prices.${index}.endMinute`)}
              >
                {TIME_SELECT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <span className="text-slate-500">Rs.</span>
              <input
                aria-label="Price in rupees"
                inputMode="decimal"
                className={`${selectClass} w-24`}
                {...register(`prices.${index}.priceRupees`)}
              />
              <Button variant="secondary" className="px-2 py-1" onClick={() => remove(index)}>
                Remove
              </Button>
              {errors.prices?.[index]?.priceRupees && (
                <span className="w-full text-red-600">
                  {errors.prices[index].priceRupees.message}
                </span>
              )}
            </div>
          ))}
        </div>
        {errors.prices?.root?.message && (
          <p className="mt-1 text-sm text-red-600">{errors.prices.root.message}</p>
        )}
        <Button
          variant="secondary"
          className="mt-2"
          onClick={() =>
            append({
              day: 'all',
              startMinute: getDefaultDayStrings(court).open,
              endMinute: getDefaultDayStrings(court).close,
              priceRupees: '',
            })
          }
        >
          Add price
        </Button>
      </section>

      {save.error && <ErrorMessage message={getApiErrorMessage(save.error)} />}
      {save.isSuccess && !isDirty && <p className="text-sm text-emerald-700">Schedule saved.</p>}

      <Button type="submit" disabled={save.isPending}>
        {save.isPending ? 'Saving…' : 'Save schedule'}
      </Button>
    </form>
  );
}
