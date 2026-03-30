import { v2 as cloudinary } from 'cloudinary';
import env from '../config/env.js';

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

export async function uploadImageBuffer({ buffer, originalName = 'product-image' }) {
  ensureCloudinaryConfigured();

  if (!buffer) {
    const error = new Error('Image buffer is required for upload.');
    error.statusCode = 400;
    throw error;
  }

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: env.cloudinaryFolder,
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

  ensureCloudinaryConfigured();

  const result = await cloudinary.uploader.destroy(publicId, {
    invalidate: true,
    resource_type: 'image'
  });

  return {
    deleted: result?.result === 'ok'
  };
}
