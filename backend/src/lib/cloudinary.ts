import { v2 as cloudinary } from 'cloudinary';

import { env } from '../config/env.js';

export type CloudinaryConfig = { cloudName: string; apiKey: string; apiSecret: string };

/** The account's credentials, or null when uploads aren't configured (all-or-none, see env.ts). */
export function getCloudinaryConfig(): CloudinaryConfig | null {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) return null;
  return {
    cloudName: CLOUDINARY_CLOUD_NAME,
    apiKey: CLOUDINARY_API_KEY,
    apiSecret: CLOUDINARY_API_SECRET,
  };
}

/**
 * Cloudinary's signature: the upload params (minus file, cloud_name, resource_type, api_key),
 * sorted by name, joined as `a=1&b=2`, with the API secret appended, then SHA-1.
 * The SDK does exactly that; it matches the worked example in Cloudinary's docs
 * ("Authentication signatures"). The secret never leaves the server: only the result does.
 */
export function signUploadParams(
  params: Record<string, string | number>,
  apiSecret: string,
): string {
  return cloudinary.utils.api_sign_request(params, apiSecret);
}

/** Every image we deliver from our account starts with this. Used to reject foreign URLs. */
export function getImageUrlPrefix(cloudName: string): string {
  return `https://res.cloudinary.com/${cloudName}/image/upload/`;
}
