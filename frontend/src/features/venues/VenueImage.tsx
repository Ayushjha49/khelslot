import { resizedImageUrl } from '../../lib/cloudinary-image';

type VenueImageProps = {
  url: string | undefined;
  venueName: string;
  widthPx: number;
  className?: string;
};

/** A venue photo, or a neutral placeholder for venues that haven't uploaded any yet. */
export function VenueImage({ url, venueName, widthPx, className = '' }: VenueImageProps) {
  if (!url) {
    return (
      <div
        className={`flex items-center justify-center bg-gradient-to-br from-emerald-600 to-emerald-800 text-lg font-semibold text-white/90 ${className}`}
      >
        <span className="px-4 text-center">{venueName}</span>
      </div>
    );
  }
  return (
    <img
      src={resizedImageUrl(url, widthPx)}
      alt={`Photo of ${venueName}`}
      // The browser only downloads off-screen photos when the user scrolls near them.
      loading="lazy"
      className={`object-cover ${className}`}
    />
  );
}
