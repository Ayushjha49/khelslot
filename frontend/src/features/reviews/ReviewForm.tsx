import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';

import { getApiErrorMessage } from '../../api/api-client';
import { Button } from '../../components/Button';
import { ErrorMessage } from '../../components/ErrorMessage';
import { TextAreaField } from '../../components/TextAreaField';
import { useCreateReview } from '../../hooks/useCreateReview';
import { type ReviewFormValues, reviewSchema } from './review-schemas';
import { StarRatingInput } from './StarRatingInput';

/** "How was your game?" on a completed booking. Shown only while the booking's canReview is true. */
export function ReviewForm({ bookingId, venueName }: { bookingId: string; venueName: string }) {
  const {
    control,
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ReviewFormValues>({
    resolver: zodResolver(reviewSchema),
    defaultValues: { rating: undefined, comment: '' },
  });
  const createReview = useCreateReview();

  return (
    <form
      onSubmit={handleSubmit((values) =>
        createReview.mutate({
          bookingId,
          rating: values.rating,
          comment: values.comment || undefined,
        }),
      )}
      className="space-y-3 rounded-xl bg-bg p-4"
      noValidate
    >
      <h2 className="font-semibold text-ink">How was your game at {venueName}?</h2>
      <Controller
        control={control}
        name="rating"
        render={({ field }) => (
          <StarRatingInput
            value={field.value}
            onChange={field.onChange}
            error={errors.rating?.message}
          />
        )}
      />
      <TextAreaField
        label="Comment (optional)"
        rows={3}
        placeholder="Turf, lights, changing rooms, staff…"
        error={errors.comment?.message}
        {...register('comment')}
      />
      {createReview.error && <ErrorMessage message={getApiErrorMessage(createReview.error)} />}
      <Button type="submit" disabled={createReview.isPending}>
        {createReview.isPending ? 'Posting…' : 'Post review'}
      </Button>
    </form>
  );
}
