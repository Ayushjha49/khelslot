import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';

import { Button } from '../../components/Button';
import { TextAreaField } from '../../components/TextAreaField';
import { type ReasonFormValues, reasonSchema } from './admin-schemas';

type ReasonFormProps = {
  label: string;
  minLength: number;
  submitLabel: string;
  isPending: boolean;
  onSubmit: (reason: string) => void;
  onCancel: () => void;
};

/** The small inline form behind every negative decision: say why, then confirm. */
export function ReasonForm({
  label,
  minLength,
  submitLabel,
  isPending,
  onSubmit,
  onCancel,
}: ReasonFormProps) {
  const schema = useMemo(() => reasonSchema(minLength), [minLength]);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ReasonFormValues>({ resolver: zodResolver(schema), defaultValues: { reason: '' } });

  return (
    <form
      onSubmit={handleSubmit((values) => onSubmit(values.reason))}
      className="space-y-2"
      noValidate
    >
      <TextAreaField
        label={label}
        rows={3}
        error={errors.reason?.message}
        {...register('reason')}
      />
      <div className="flex gap-2">
        <Button type="submit" variant="danger" disabled={isPending}>
          {isPending ? 'Saving…' : submitLabel}
        </Button>
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
