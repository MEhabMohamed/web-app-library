import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import { getJwtSecret } from './config.js';

dotenv.config();

export function verifyAdminToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access denied. No token provided.' });
  }

  let secret;
  try {
    secret = getJwtSecret();
  } catch (err) {
    return res.status(500).json({ error: 'Server authentication configuration error.' });
  }

  try {
    const verified = jwt.verify(token, secret);
    req.admin = verified;
    next();
  } catch (err) {
    res.status(403).json({ error: 'Invalid or expired token.' });
  }
}
