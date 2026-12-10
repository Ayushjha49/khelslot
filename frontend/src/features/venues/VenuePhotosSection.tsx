import type { Venue } from '../../api/api-types';

/** Venue photos. Uploading goes straight to Cloudinary with a server signature (being added). */
export function VenuePhotosSection({ venue }: { venue: Venue }) {
  return (
    <div className="space-y-3">
      {venue.images.length > 0 ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {venue.images.map((url) => (
            <li key={url}>
              <img src={url} alt="" className="aspect-video w-full rounded-md object-cover" />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-slate-600">No photos yet.</p>
      )}
      <p className="text-sm text-slate-500">Photo uploads are coming soon.</p>
    </div>
  );
}
