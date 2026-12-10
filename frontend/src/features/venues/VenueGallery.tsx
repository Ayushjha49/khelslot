import { useState } from 'react';

import { resizedImageUrl } from '../../lib/cloudinary-image';
import { VenueImage } from './VenueImage';

/** Big photo plus a row of thumbnails; clicking a thumbnail shows it big. */
export function VenueGallery({ images, venueName }: { images: string[]; venueName: string }) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const selectedImage = images[selectedIndex] ?? images[0];

  return (
    <div className="space-y-2">
      <VenueImage
        url={selectedImage}
        venueName={venueName}
        widthPx={1200}
        className="aspect-video w-full rounded-lg"
      />
      {images.length > 1 && (
        <ul className="flex gap-2 overflow-x-auto pb-1">
          {images.map((url, index) => (
            <li key={url} className="shrink-0">
              <button
                type="button"
                onClick={() => setSelectedIndex(index)}
                aria-label={`Show photo ${index + 1} of ${images.length}`}
                aria-pressed={index === selectedIndex}
                className={`block overflow-hidden rounded-md border-2 focus:ring-2 focus:ring-emerald-600/40 focus:outline-none ${
                  index === selectedIndex ? 'border-emerald-600' : 'border-transparent'
                }`}
              >
                <img
                  src={resizedImageUrl(url, 200)}
                  alt=""
                  loading="lazy"
                  className="h-16 w-24 object-cover"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
