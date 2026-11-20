import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';

function resolveJwtSecret() {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16) {
    return process.env.JWT_SECRET.trim();
  }
  if (isProd) {
    throw new Error('FATAL: JWT_SECRET must be set (min 16 chars) in production.');
  }
  console.warn('[CONFIG] JWT_SECRET not set; using ephemeral dev secret.');
  return crypto.randomBytes(32).toString('hex');
}

function parseOrigins(raw) {
  if (!raw) return ['http://localhost:5000', 'http://localhost:3000', 'http://localhost:5173'];
  return raw.split(',').map((o) => o.trim()).filter(Boolean);
}

export const env = {
  nodeEnv,
  isProd,
  port: parseInt(process.env.PORT || '5000', 10),
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'web_app_library_db',
  },
  auth: {
    jwtSecret: resolveJwtSecret(),
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '24h',
    adminPassword: process.env.ADMIN_PASSWORD || '',
  },
  email: {
    user: process.env.EMAIL_USER || '',
    pass: process.env.EMAIL_PASS || '',
  },
  cors: {
    origins: parseOrigins(process.env.CORS_ORIGINS),
  },
};
