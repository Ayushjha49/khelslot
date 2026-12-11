import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';

import { getApiErrorMessage } from '../../api/api-client';
import { Button } from '../../components/Button';
import { ErrorMessage } from '../../components/ErrorMessage';
import { SelectField } from '../../components/SelectField';
import { TextField } from '../../components/TextField';
import { COURT_TYPE_OPTIONS, SLOT_DURATION_OPTIONS } from './court-options';
import { type CourtFormValues, courtFormSchema } from './court-schemas';

type CourtFormProps = {
  defaultValues?: CourtFormValues;
  submitLabel: string;
  onSubmit: (values: CourtFormValues) => Promise<void>;
  onCancel?: () => void;
};

/** Add a court, or edit an existing one's name, type, surface and slot length. */
export function CourtForm({ defaultValues, submitLabel, onSubmit, onCancel }: CourtFormProps) {
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CourtFormValues>({
    resolver: zodResolver(courtFormSchema),
    defaultValues: defaultValues ?? {
      name: '',
      type: 'FIVE_A_SIDE',
      surface: 'Artificial turf',
      slotDurationMinutes: '60',
    },
  });

  async function handleSave(values: CourtFormValues) {
    try {
      await onSubmit(values);
      // A new-court form empties itself for the next court; an edit form keeps what was saved.
      reset(defaultValues ? values : undefined);
    } catch (error) {
      setError('root.server', { message: getApiErrorMessage(error) });
    }
  }

  return (
    <form onSubmit={handleSubmit(handleSave)} noValidate className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          label="Court name"
          placeholder="Court A"
          error={errors.name?.message}
          {...register('name')}
        />
        <TextField label="Surface" error={errors.surface?.message} {...register('surface')} />
        <SelectField label="Type" options={COURT_TYPE_OPTIONS} {...register('type')} />
        <SelectField
          label="Slot length"
          options={SLOT_DURATION_OPTIONS}
          {...register('slotDurationMinutes')}
        />
      </div>

      {errors.root?.server?.message && <ErrorMessage message={errors.root.server.message} />}

      <div className="flex gap-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Saving…' : submitLabel}
        </Button>
        {onCancel && (
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
