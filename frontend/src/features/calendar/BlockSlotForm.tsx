import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';

import { getApiErrorMessage } from '../../api/api-client';
import { createBlock } from '../../api/owner-bookings-api';
import type { Slot } from '../../api/api-types';
import { Button } from '../../components/Button';
import { ErrorMessage } from '../../components/ErrorMessage';
import { SelectField } from '../../components/SelectField';
import { TextField } from '../../components/TextField';
import { useOwnerCalendarMutation } from '../../hooks/useOwnerCalendarMutation';
import { formatKathmanduTime } from '../../lib/kathmandu-date';
import { type BlockFormValues, blockSchema } from './calendar-schemas';

type BlockSlotFormProps = {
  courtId: string;
  /** The selected slot and the free ones right after it, in order: the block can run until any of their ends. */
  slots: Slot[];
};

/** Closes the selected slot, and optionally the free slots after it, for maintenance or an event. */
export function BlockSlotForm({ courtId, slots }: BlockSlotFormProps) {
  const first = slots[0];
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<BlockFormValues>({
    resolver: zodResolver(blockSchema),
    defaultValues: { endsAt: first?.endsAt ?? '', reason: '' },
  });
  const mutation = useOwnerCalendarMutation((values: BlockFormValues) =>
    createBlock(courtId, {
      startsAt: first!.startsAt,
      endsAt: values.endsAt,
      reason: values.reason || undefined,
    }),
  );
  if (!first) return null;

  return (
    <form
      onSubmit={handleSubmit((values) => mutation.mutate(values))}
      className="space-y-3"
      noValidate
    >
      <SelectField
        label="Until"
        options={slots.map((slot) => ({
          value: slot.endsAt,
          label: formatKathmanduTime(slot.endsAt),
        }))}
        error={errors.endsAt?.message}
        {...register('endsAt')}
      />
      <TextField
        label="Reason (only you see it)"
        placeholder="Maintenance, private event…"
        error={errors.reason?.message}
        {...register('reason')}
      />
      {mutation.error && <ErrorMessage message={getApiErrorMessage(mutation.error)} />}
      <Button type="submit" variant="secondary" disabled={mutation.isPending} className="w-full">
        {mutation.isPending ? 'Blocking…' : 'Block'}
      </Button>
    </form>
  );
}
