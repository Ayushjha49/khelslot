import { AppError } from '../../lib/app-error.js';
import { getCloudinaryConfig, signUploadParams } from '../../lib/cloudinary.js';

// All venue photos land in one folder of our Cloudinary account (organisation only: what makes an
// image acceptable is that its URL belongs to our account, checked in venues.schema.ts).
const VENUE_IMAGE_FOLDER = 'khelslot/venues';

export type UploadSignature = {
  uploadUrl: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  signature: string;
};

/**
 * Everything the browser needs to upload ONE image straight to Cloudinary, without our server
 * handling the bytes. The browser must send exactly these params: changing any of them (e.g. the
 * folder) breaks the signature. Cloudinary accepts the signature for one hour from `timestamp`.
 */
export function createVenueImageUploadSignature(): UploadSignature {
  const config = getCloudinaryConfig();
  if (!config) {
    throw new AppError(
      503,
      'Photo uploads are not configured on this server',
      'UPLOADS_NOT_CONFIGURED',
    );
  }

  const timestamp = Math.floor(Date.now() / 1000); // Unix time in SECONDS, as Cloudinary expects
  const paramsToSign = { folder: VENUE_IMAGE_FOLDER, timestamp };

  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${config.cloudName}/image/upload`,
    apiKey: config.apiKey,
    timestamp,
    folder: VENUE_IMAGE_FOLDER,
    signature: signUploadParams(paramsToSign, config.apiSecret),
  };
}
