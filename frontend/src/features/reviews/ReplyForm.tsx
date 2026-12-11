import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { getApiErrorMessage } from '../../api/api-client';
import type { Review } from '../../api/api-types';
import { Button } from '../../components/Button';
import { ErrorMessage } from '../../components/ErrorMessage';
import { TextAreaField } from '../../components/TextAreaField';
import { useReplyToReview } from '../../hooks/useReplyToReview';
import { type ReplyFormValues, replySchema } from './review-schemas';

/** The owner's public reply under a review: a button that opens a small form ("Edit" once replied). */
export function ReplyForm({ review }: { review: Review }) {
  const [isOpen, setIsOpen] = useState(false);
  const reply = useReplyToReview();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ReplyFormValues>({
    resolver: zodResolver(replySchema),
    defaultValues: { reply: review.ownerReply ?? '' },
  });

  if (!isOpen) {
    return (
      <Button variant="ghost" className="-ml-3 px-3 py-1.5" onClick={() => setIsOpen(true)}>
        {review.ownerReply ? 'Edit reply' : 'Reply'}
      </Button>
    );
  }

  return (
    <form
      onSubmit={handleSubmit((values) =>
        reply.mutate(
          { reviewId: review.id, reply: values.reply },
          { onSuccess: () => setIsOpen(false) },
        ),
      )}
      className="space-y-2"
      noValidate
    >
      <TextAreaField
        label="Your public reply"
        rows={3}
        error={errors.reply?.message}
        {...register('reply')}
      />
      {reply.error && <ErrorMessage message={getApiErrorMessage(reply.error)} />}
      <div className="flex gap-2">
        <Button type="submit" disabled={reply.isPending}>
          {reply.isPending ? 'Saving…' : 'Post reply'}
        </Button>
        <Button variant="outline" onClick={() => setIsOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
