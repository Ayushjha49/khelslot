import { PitchGraphic } from '../../components/PitchGraphic';
import { resizedImageUrl } from '../../lib/cloudinary-image';

type VenueImageProps = {
  url: string | undefined;
  venueName: string;
  widthPx: number;
  className?: string;
};

/**
 * A venue photo, or the pitch graphic for venues without photos yet. The placeholder is
 * decorative (hidden from screen readers): the venue's name is always printed right next to it.
 */
export function VenueImage({ url, venueName, widthPx, className = '' }: VenueImageProps) {
  if (!url) {
    return <PitchGraphic className={`block ${className}`} />;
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
