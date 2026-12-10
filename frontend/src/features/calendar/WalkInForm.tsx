import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';

import { getApiErrorMessage } from '../../api/api-client';
import { createWalkIn } from '../../api/owner-bookings-api';
import { Button } from '../../components/Button';
import { ErrorMessage } from '../../components/ErrorMessage';
import { TextField } from '../../components/TextField';
import { useOwnerCalendarMutation } from '../../hooks/useOwnerCalendarMutation';
import { type WalkInFormValues, walkInSchema } from './calendar-schemas';

type WalkInFormProps = { courtId: string; startsAt: string };

/** Books the selected slot for a phone or desk customer. They pay at the venue. */
export function WalkInForm({ courtId, startsAt }: WalkInFormProps) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<WalkInFormValues>({
    resolver: zodResolver(walkInSchema),
    defaultValues: { customerName: '', customerPhone: '' },
  });
  const mutation = useOwnerCalendarMutation((values: WalkInFormValues) =>
    createWalkIn(courtId, { startsAt, ...values }),
  );

  return (
    <form
      onSubmit={handleSubmit((values) => mutation.mutate(values))}
      className="space-y-3"
      noValidate
    >
      <TextField
        label="Customer name"
        autoComplete="off"
        error={errors.customerName?.message}
        {...register('customerName')}
      />
      <TextField
        label="Phone"
        inputMode="tel"
        autoComplete="off"
        error={errors.customerPhone?.message}
        {...register('customerPhone')}
      />
      {mutation.error && <ErrorMessage message={getApiErrorMessage(mutation.error)} />}
      <Button type="submit" disabled={mutation.isPending} className="w-full">
        {mutation.isPending ? 'Booking…' : 'Book walk-in'}
      </Button>
    </form>
  );
}
