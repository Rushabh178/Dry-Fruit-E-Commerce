import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isCloudinaryConfigured, uploadImageBuffer } from './cloudinary.js';

export const UPLOADS_DIR = fileURLToPath(new URL('../../uploads', import.meta.url));
const PROOF_SUBDIR = 'delivery-proofs';

const EXTENSIONS = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif'
};

/**
 * Stores a delivery photo and returns its public URL.
 * Uses Cloudinary when configured; otherwise saves to server/uploads/ (served at /uploads).
 */
export async function saveDeliveryProof({ buffer, mimetype, orderId, baseUrl }) {
  if (isCloudinaryConfigured()) {
    const uploaded = await uploadImageBuffer({
      buffer,
      originalName: `delivery-${orderId}`,
      mimetype,
      folder: 'nutrigold/delivery-proofs'
    });
    return uploaded.secureUrl;
  }

  const extension = EXTENSIONS[mimetype] || 'jpg';
  const fileName = `${orderId}-${Date.now()}.${extension}`;
  const directory = path.join(UPLOADS_DIR, PROOF_SUBDIR);
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, fileName), buffer);
  return `${baseUrl}/uploads/${PROOF_SUBDIR}/${fileName}`;
}
