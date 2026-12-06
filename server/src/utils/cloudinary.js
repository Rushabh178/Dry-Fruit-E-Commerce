import { v2 as cloudinary } from 'cloudinary';
import env from '../config/env.js';
import { S3_KEY_PREFIX, deleteFromS3, isS3Configured, uploadToS3 } from './s3.js';

let configured = false;

function ensureCloudinaryConfigured() {
  if (configured) {
    return;
  }

  if (!env.cloudinaryCloudName || !env.cloudinaryApiKey || !env.cloudinaryApiSecret) {
    const error = new Error('Cloudinary environment variables are not configured.');
    error.statusCode = 500;
    throw error;
  }

  cloudinary.config({
    cloud_name: env.cloudinaryCloudName,
    api_key: env.cloudinaryApiKey,
    api_secret: env.cloudinaryApiSecret,
    secure: true
  });

  configured = true;
}

export function extractCloudinaryPublicId(url) {
  if (!url || typeof url !== 'string' || !url.includes('res.cloudinary.com')) {
    return '';
  }

  const uploadToken = '/upload/';
  const uploadIndex = url.indexOf(uploadToken);
  if (uploadIndex === -1) {
    return '';
  }

  let pathAfterUpload = url.slice(uploadIndex + uploadToken.length);
  pathAfterUpload = pathAfterUpload.replace(/^v\d+\//, '');

  const lastDotIndex = pathAfterUpload.lastIndexOf('.');
  if (lastDotIndex === -1) {
    return '';
  }

  return pathAfterUpload.slice(0, lastDotIndex);
}

/** True when some remote image store (S3 or Cloudinary) is set up. */
export function isCloudinaryConfigured() {
  return isS3Configured() || Boolean(env.cloudinaryCloudName && env.cloudinaryApiKey && env.cloudinaryApiSecret);
}

// NOTE: despite the file name, this is the app's single image-storage entry point.
// With S3_BUCKET set, new uploads go to S3; otherwise they go to Cloudinary (the original behaviour).
export async function uploadImageBuffer({ buffer, originalName = 'product-image', folder, mimetype }) {
  if (isS3Configured()) {
    const sub = String(folder || 'products').replace(/^nutrigold\//, '');
    return uploadToS3({ buffer, mimetype, folder: sub });
  }
  ensureCloudinaryConfigured();

  if (!buffer) {
    const error = new Error('Image buffer is required for upload.');
    error.statusCode = 400;
    throw error;
  }

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: folder || env.cloudinaryFolder,
        resource_type: 'image',
        use_filename: true,
        unique_filename: true,
        overwrite: false,
        filename_override: String(originalName || 'product-image')
      },
      (error, result) => {
        if (error) {
          const nextError = new Error('Cloudinary upload failed.');
          nextError.statusCode = 502;
          return reject(nextError);
        }

        return resolve({
          secureUrl: result?.secure_url || '',
          publicId: result?.public_id || ''
        });
      }
    );

    stream.end(buffer);
  });
}

export async function deleteCloudinaryImage(publicId) {
  if (!publicId) {
    return { deleted: false };
  }

  // Images uploaded to S3 carry an "s3/…" key; anything else is an older Cloudinary asset.
  if (publicId.startsWith(S3_KEY_PREFIX)) {
    return deleteFromS3(publicId);
  }
  if (!(env.cloudinaryCloudName && env.cloudinaryApiKey && env.cloudinaryApiSecret)) {
    return { deleted: false };
  }

  ensureCloudinaryConfigured();

  const result = await cloudinary.uploader.destroy(publicId, {
    invalidate: true,
    resource_type: 'image'
  });

  return {
    deleted: result?.result === 'ok'
  };
}
