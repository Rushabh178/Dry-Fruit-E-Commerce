import { randomUUID } from 'node:crypto';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import env from '../config/env.js';

// Keys we create always start with this, so we can tell them apart from old Cloudinary public ids.
export const S3_KEY_PREFIX = 's3/';

const EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif' };

let client = null;

export function isS3Configured() {
  return Boolean(env.s3Bucket);
}

function getClient() {
  // On EC2 the instance's IAM role supplies credentials automatically — no keys in .env.
  // Locally you can set AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY (the SDK reads them itself).
  if (!client) client = new S3Client({ region: env.awsRegion });
  return client;
}

/** Public URL of an object: CloudFront / custom domain when set, otherwise the plain S3 URL. */
export function s3PublicUrl(key) {
  const base = env.s3PublicUrl || `https://${env.s3Bucket}.s3.${env.awsRegion}.amazonaws.com`;
  return `${base.replace(/\/+$/, '')}/${key}`;
}

export async function uploadToS3({ buffer, mimetype = 'image/jpeg', folder = 'products' }) {
  if (!buffer) {
    throw Object.assign(new Error('Image buffer is required for upload.'), { statusCode: 400 });
  }
  const extension = EXTENSIONS[mimetype] || 'jpg';
  // Random names: files are readable by URL, so they must not be guessable.
  const key = `${S3_KEY_PREFIX}${folder.replace(/^\/+|\/+$/g, '')}/${randomUUID()}.${extension}`;
  try {
    await getClient().send(
      new PutObjectCommand({
        Bucket: env.s3Bucket,
        Key: key,
        Body: buffer,
        ContentType: mimetype,
        CacheControl: 'public, max-age=31536000, immutable'
      })
    );
  } catch (error) {
    console.error('S3 upload failed:', error?.message);
    throw Object.assign(new Error('Image upload failed.'), { statusCode: 502 });
  }
  return { secureUrl: s3PublicUrl(key), publicId: key };
}

export async function deleteFromS3(key) {
  if (!key || !key.startsWith(S3_KEY_PREFIX)) return { deleted: false };
  await getClient().send(new DeleteObjectCommand({ Bucket: env.s3Bucket, Key: key }));
  return { deleted: true };
}

/** Private objects (finance documents): never given a public URL; read back through the API. */
export async function putPrivateObject({ key, buffer, mimetype }) {
  await getClient().send(
    new PutObjectCommand({ Bucket: env.s3Bucket, Key: key, Body: buffer, ContentType: mimetype, CacheControl: 'private, no-store' })
  );
}

export async function getPrivateObject(key) {
  const result = await getClient().send(new GetObjectCommand({ Bucket: env.s3Bucket, Key: key }));
  const chunks = [];
  for await (const chunk of result.Body) chunks.push(chunk);
  return Buffer.concat(chunks);
}
