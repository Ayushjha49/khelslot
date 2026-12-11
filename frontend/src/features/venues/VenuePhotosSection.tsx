import { useMutation, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { type ChangeEvent, useState } from 'react';

import { getApiErrorMessage } from '../../api/api-client';
import type { Venue } from '../../api/api-types';
import { uploadVenueImage } from '../../api/uploads-api';
import { updateVenue } from '../../api/venues-api';
import { Button } from '../../components/Button';
import { ErrorMessage } from '../../components/ErrorMessage';
import { MY_VENUES_KEY } from './venue-query-keys';

const MAX_PHOTOS = 8; // same limit as the backend
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function describeError(error: unknown): string {
  // 503 from our API = this server has no Cloudinary keys; say so plainly.
  if (axios.isAxiosError(error) && error.response?.status === 503) {
    return 'Photo uploads are not set up on this server yet.';
  }
  return error instanceof Error && !axios.isAxiosError(error)
    ? error.message
    : getApiErrorMessage(error);
}

/** Upload, reorder (first photo = cover) and remove venue photos. */
export function VenuePhotosSection({ venue }: { venue: Venue }) {
  const queryClient = useQueryClient();
  const [fileError, setFileError] = useState<string | null>(null);

  // Every change saves the whole list (the backend checks each URL belongs to our account).
  const saveImages = useMutation({
    mutationFn: (images: string[]) => updateVenue(venue.id, { images }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: MY_VENUES_KEY }),
  });

  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      const urls: string[] = [];
      // One at a time: a failure stops the rest, and what already uploaded is still saved below.
      for (const file of files) urls.push(await uploadVenueImage(file));
      return urls;
    },
    onSuccess: (urls) => saveImages.mutate([...venue.images, ...urls]),
  });

  const spaceLeft = MAX_PHOTOS - venue.images.length;
  const isBusy = upload.isPending || saveImages.isPending;

  function handleFilesChosen(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = ''; // choosing the same file again should trigger a new upload
    setFileError(null);

    const problem = files.find(
      (file) => !ACCEPTED_TYPES.includes(file.type) || file.size > MAX_FILE_BYTES,
    );
    if (problem) {
      setFileError(`${problem.name}: use a JPG, PNG or WebP image of at most 5 MB.`);
      return;
    }
    if (files.length > spaceLeft) {
      setFileError(`You can add ${spaceLeft} more photo${spaceLeft === 1 ? '' : 's'}.`);
      return;
    }
    if (files.length > 0) upload.mutate(files);
  }

  function handleMakeCover(url: string) {
    saveImages.mutate([url, ...venue.images.filter((image) => image !== url)]);
  }

  function handleRemove(url: string) {
    saveImages.mutate(venue.images.filter((image) => image !== url));
  }

  const error = upload.error ?? saveImages.error;

  return (
    <div className="space-y-4">
      {venue.images.length > 0 ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {venue.images.map((url, index) => (
            <li key={url} className="space-y-2 rounded-xl border border-border bg-surface p-2">
              <img src={url} alt="" className="aspect-video w-full rounded object-cover" />
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {index === 0 ? (
                  <span className="rounded-full bg-accent-soft px-2 py-0.5 font-medium text-accent-ink">
                    Cover
                  </span>
                ) : (
                  <Button
                    variant="outline"
                    className="px-2 py-1"
                    disabled={isBusy}
                    onClick={() => handleMakeCover(url)}
                  >
                    Make cover
                  </Button>
                )}
                <Button
                  variant="danger"
                  className="px-2 py-1"
                  disabled={isBusy}
                  onClick={() => handleRemove(url)}
                >
                  Remove
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted">No photos yet. The first photo is shown as the cover.</p>
      )}

      {spaceLeft > 0 ? (
        <label className="inline-block cursor-pointer rounded-xl border border-border bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-booked has-disabled:cursor-not-allowed has-disabled:opacity-60 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent-ink">
          {upload.isPending ? 'Uploading…' : 'Add photos'}
          <input
            type="file"
            accept={ACCEPTED_TYPES.join(',')}
            multiple
            className="sr-only"
            disabled={isBusy}
            onChange={handleFilesChosen}
          />
        </label>
      ) : (
        <p className="text-sm text-muted">Maximum of {MAX_PHOTOS} photos reached.</p>
      )}
      <p className="text-xs text-muted">JPG, PNG or WebP, up to 5 MB each.</p>

      {fileError && <ErrorMessage message={fileError} />}
      {error && <ErrorMessage message={describeError(error)} />}
    </div>
  );
}
