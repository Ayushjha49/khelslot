/**
 * Asks Cloudinary for a resized, compressed copy of an uploaded image, by adding a transformation
 * to the delivery URL (…/image/upload/<transformation>/v123/…). Owners upload phone photos of
 * several MB; a venue card needs ~600 px. c_limit only shrinks (never enlarges); f_auto/q_auto pick the best format and quality per browser.
 * URLs that aren't Cloudinary uploads are returned unchanged.
 */
export function resizedImageUrl(url: string, widthPx: number): string {
  const marker = '/image/upload/';
  if (!url.includes(marker)) return url;
  return url.replace(marker, `${marker}c_limit,w_${widthPx},f_auto,q_auto/`);
}
