import { apiClient } from './api-client';
import type { ApiSuccess } from './api-types';

type UploadSignature = {
  uploadUrl: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  signature: string;
};

/**
 * Uploads one image straight from the browser to Cloudinary, in two steps:
 *   1. our API signs the upload (it holds the secret; we never see it);
 *   2. the browser sends the file to Cloudinary with that signature.
 * Our server never handles the image bytes. Returns the image's https URL.
 */
export async function uploadVenueImage(file: File): Promise<string> {
  const response = await apiClient.post<ApiSuccess<UploadSignature>>(
    '/uploads/venue-image-signature',
  );
  const { uploadUrl, apiKey, timestamp, folder, signature } = response.data.data;

  // Exactly the signed params, plus file and api_key (which aren't part of the signature).
  const formData = new FormData();
  formData.append('file', file);
  formData.append('api_key', apiKey);
  formData.append('timestamp', String(timestamp));
  formData.append('folder', folder);
  formData.append('signature', signature);

  // Plain fetch, NOT apiClient: apiClient would attach our access token, and that must never be
  // sent to a third party.
  const uploadResponse = await fetch(uploadUrl, { method: 'POST', body: formData });
  const body = (await uploadResponse.json()) as {
    secure_url?: string;
    error?: { message: string };
  };
  if (!uploadResponse.ok || !body.secure_url) {
    throw new Error(body.error?.message ?? `Upload failed (HTTP ${uploadResponse.status})`);
  }
  return body.secure_url;
}
