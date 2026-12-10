import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';

import { getApiErrorMessage } from '../../api/api-client';
import { Button } from '../../components/Button';
import { ErrorMessage } from '../../components/ErrorMessage';
import { SelectField } from '../../components/SelectField';
import { TextAreaField } from '../../components/TextAreaField';
import { TextField } from '../../components/TextField';
import { VENUE_AMENITIES, VENUE_AREAS, VENUE_CITIES } from './venue-options';
import { type VenueFormValues, venueFormSchema } from './venue-schemas';

const toOptions = (values: readonly string[], placeholder: string) => [
  { value: '', label: placeholder },
  ...values.map((value) => ({ value, label: value })),
];

type VenueDetailsFormProps = {
  defaultValues?: Partial<VenueFormValues>;
  submitLabel: string;
  onSubmit: (values: VenueFormValues) => Promise<void>;
};

/** Used for both "Add venue" (step 1) and "Edit details": one form, two pages. */
export function VenueDetailsForm({ defaultValues, submitLabel, onSubmit }: VenueDetailsFormProps) {
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<VenueFormValues>({
    resolver: zodResolver(venueFormSchema),
    defaultValues: { amenities: [], ...defaultValues },
  });

  async function handleSave(values: VenueFormValues) {
    try {
      await onSubmit(values);
      // The saved values become the new "clean" state, so the Save button disables again.
      reset(values);
    } catch (error) {
      setError('root.server', { message: getApiErrorMessage(error) });
    }
  }

  return (
    <form onSubmit={handleSubmit(handleSave)} noValidate className="space-y-4">
      <TextField label="Venue name" error={errors.name?.message} {...register('name')} />
      <TextAreaField
        label="Description"
        error={errors.description?.message}
        {...register('description')}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Area"
          options={toOptions(VENUE_AREAS, 'Choose an area')}
          error={errors.area?.message}
          {...register('area')}
        />
        <SelectField
          label="City"
          options={toOptions(VENUE_CITIES, 'Choose a city')}
          error={errors.city?.message}
          {...register('city')}
        />
      </div>

      <TextField label="Address" error={errors.address?.message} {...register('address')} />
      <TextField
        label="Phone"
        type="tel"
        inputMode="numeric"
        placeholder="01XXXXXXX or 98XXXXXXXX"
        error={errors.phone?.message}
        {...register('phone')}
      />

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-slate-700">Amenities</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {VENUE_AMENITIES.map((amenity) => (
            <label key={amenity} className="flex items-center gap-2 text-sm text-slate-700">
              {/* Same name + a value on each checkbox: React Hook Form collects the checked ones. */}
              <input type="checkbox" value={amenity} {...register('amenities')} />
              {amenity}
            </label>
          ))}
        </div>
      </fieldset>

      {errors.root?.server?.message && <ErrorMessage message={errors.root.server.message} />}

      <Button type="submit" disabled={isSubmitting || (defaultValues !== undefined && !isDirty)}>
        {isSubmitting ? 'Saving…' : submitLabel}
      </Button>
    </form>
  );
}
