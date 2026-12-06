import dotenv from 'dotenv';

dotenv.config();

function parseClientUrls() {
  const raw = String(process.env.CLIENT_URLS || process.env.CLIENT_URL || '').trim();
  if (!raw) {
    return ['http://localhost:5173'];
  }

  const urls = raw
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);

  return urls.length > 0 ? urls : ['http://localhost:5173'];
}

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  clientUrls: parseClientUrls(),
  mongoUri: process.env.MONGODB_URI || '',
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
  cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
  cloudinaryApiKey: process.env.CLOUDINARY_API_KEY || '',
  cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET || '',
  cloudinaryFolder: process.env.CLOUDINARY_PRODUCTS_FOLDER || 'nutrigold/products',
  // Image storage on AWS S3 (used instead of Cloudinary when S3_BUCKET is set)
  s3Bucket: process.env.S3_BUCKET || '',
  s3PublicUrl: process.env.S3_PUBLIC_URL || '',
  awsRegion: process.env.AWS_REGION || 'ap-south-1',
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
  deliveryFee: Number(process.env.DELIVERY_FEE ?? 99),
  freeDeliveryThreshold: Number(process.env.FREE_DELIVERY_THRESHOLD ?? 1000),
  smtpHost: process.env.SMTP_HOST || 'smtp.gmail.com',
  smtpPort: Number(process.env.SMTP_PORT) || 587,
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
  smtpFrom: process.env.SMTP_FROM || ''
};

export default env;
