import express from 'express';
import cors from 'cors';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import nodemailer from 'nodemailer';
import { 
  initStorage, 
  getAdminPasswordHash,
  setAdminPasswordHash,
  getApps, 
  addApp, 
  updateApp, 
  reorderApps, 
  deleteApp, 
  getPendingApps, 
  approvePendingApp, 
  rejectPendingApp, 
  checkStorageStatus 
} from './storage.js';
import { verifyAdminToken } from './middleware.js';
import { getJwtSecret } from './config.js';

dotenv.config();

// Configure SMTP email transporter using Gmail credentials
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;

// Ensure upload directory exists
const uploadDir = path.join(__dirname, '../public/uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Multer Storage Configuration for App Thumbnails - store in memory for Base64 conversion
const storage = multer.memoryStorage();

const upload = multer({ 
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB Limit
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|webp|gif/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    if (extname && mimetype) {
      return cb(null, true);
    }
    cb(new Error('Only images are allowed (jpeg, jpg, png, webp, gif)'));
  }
});

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static assets
app.use(express.static(path.join(__dirname, '../public')));

// --- API Routes ---

// Token verification
app.get('/api/auth/verify', verifyAdminToken, (req, res) => {
  res.json({ valid: true });
});

// Admin Login
app.post('/api/auth/login', async (req, res) => {
  const { password } = req.body;
  if (!password) {
    return res.status(400).json({ error: 'Passcode is required' });
  }

  try {
    const jwtSecret = getJwtSecret();
    const hashedPassword = getAdminPasswordHash();
    if (!hashedPassword) {
      return res.status(500).json({ error: 'Admin settings not initialized' });
    }

    const isMatch = await bcrypt.compare(password, hashedPassword);
    if (!isMatch) {
      return res.status(401).json({ error: 'Incorrect passcode' });
    }

    const token = jwt.sign({ admin: true }, jwtSecret, { expiresIn: '24h' });
    res.json({ token });
  } catch (err) {
    console.error('Login error:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// Change Password
app.post('/api/auth/change-password', verifyAdminToken, async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: 'Current and new passcodes are required' });
  }

  try {
    const hashedPassword = getAdminPasswordHash();
    if (!hashedPassword) {
      return res.status(500).json({ error: 'Admin settings not initialized' });
    }

    const isMatch = await bcrypt.compare(currentPassword, hashedPassword);
    if (!isMatch) {
      return res.status(400).json({ error: 'Incorrect current passcode' });
    }

    const salt = await bcrypt.genSalt(10);
    const newHash = await bcrypt.hash(newPassword, salt);
    setAdminPasswordHash(newHash);

    res.json({ message: 'Passcode changed successfully' });
  } catch (err) {
    console.error('Change password error:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// Storage connection status check
app.get('/api/status', (req, res) => {
  const status = checkStorageStatus();
  res.json(status);
});

// Get Apps
app.get('/api/apps', (req, res) => {
  try {
    const apps = getApps();
    res.json(apps);
  } catch (err) {
    console.error('Get apps error:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// Add App
app.post('/api/apps', upload.single('thumbnailFile'), (req, res) => {
  const { name, link, thumbnailUrl, email } = req.body;

  if (!name || !link) {
    return res.status(400).json({ error: 'Name and link are required' });
  }

  // Check authorization token to see if request is from an admin
  const authHeader = req.headers.authorization;
  let isRequestAdmin = false;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    try {
      jwt.verify(token, getJwtSecret());
      isRequestAdmin = true;
    } catch (err) {
      // Invalid token, treat as guest suggestion
    }
  }

  // Non-logged users MUST provide an email
  if (!isRequestAdmin && !email) {
    return res.status(400).json({ error: 'Email is required for shortcut suggestions' });
  }

  // Determine thumbnail path/url
  let thumbnail = '';
  if (req.file) {
    const b64 = req.file.buffer.toString('base64');
    thumbnail = `data:${req.file.mimetype};base64,${b64}`;
  } else if (thumbnailUrl) {
    thumbnail = thumbnailUrl;
  } else {
    // Beautiful abstract default icon
    thumbnail = 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=128&h=128&fit=crop&q=80';
  }

  try {
    const result = addApp({ name, link, thumbnail, email, isRequestAdmin });
    if (result.isPending) {
      res.status(201).json({ status: 'pending', data: result.app });
    } else {
      res.status(201).json(result.app);
    }
  } catch (err) {
    console.error('Add app error:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// Reorder Apps
app.put('/api/apps/reorder', verifyAdminToken, (req, res) => {
  const { orders } = req.body; // Array of { id, position }
  if (!orders || !Array.isArray(orders)) {
    return res.status(400).json({ error: 'Invalid reorder body' });
  }

  try {
    reorderApps(orders);
    res.json({ message: 'Apps reordered successfully' });
  } catch (err) {
    console.error('Reorder error:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// Edit App shortcut details (requires Admin auth)
app.put('/api/apps/:id', verifyAdminToken, upload.single('thumbnailFile'), (req, res) => {
  const { id } = req.params;
  const { name, link, thumbnailUrl } = req.body;

  if (!name || !link) {
    return res.status(400).json({ error: 'Name and link are required' });
  }

  // Determine thumbnail path/url
  let thumbnail = thumbnailUrl || '';
  if (req.file) {
    const b64 = req.file.buffer.toString('base64');
    thumbnail = `data:${req.file.mimetype};base64,${b64}`;
  }

  try {
    const updated = updateApp(id, { name, link, thumbnail });
    if (!updated) {
      return res.status(404).json({ error: 'App not found' });
    }
    res.json(updated);
  } catch (err) {
    console.error('Update app error:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// Delete App
app.delete('/api/apps/:id', verifyAdminToken, (req, res) => {
  const { id } = req.params;

  try {
    const deleted = deleteApp(id);
    if (!deleted) {
      return res.status(404).json({ error: 'App not found' });
    }

    // Clean up local thumbnail upload if applicable
    if (deleted.thumbnail && deleted.thumbnail.startsWith('/uploads/')) {
      const filename = deleted.thumbnail.replace('/uploads/', '');
      const resolvedUploadDir = path.resolve(uploadDir);
      const filePath = path.resolve(resolvedUploadDir, path.basename(filename));
      if (filePath.startsWith(resolvedUploadDir + path.sep) && fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }

    res.json({ message: 'App removed successfully' });
  } catch (err) {
    console.error('Delete app error:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get pending apps queue (requires Admin auth)
app.get('/api/pending-apps', verifyAdminToken, (req, res) => {
  try {
    const pending = getPendingApps();
    res.json(pending);
  } catch (err) {
    console.error('Get pending apps error:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// Approve app request (requires Admin auth)
app.post('/api/pending-apps/:id/approve', verifyAdminToken, (req, res) => {
  const { id } = req.params;

  try {
    const result = approvePendingApp(id);
    if (!result) {
      return res.status(404).json({ error: 'Request not found' });
    }

    const { email, name, link } = result;

    // Send Acceptance Email if email provided
    if (email && process.env.EMAIL_USER && process.env.EMAIL_PASS) {
      const mailOptions = {
        from: process.env.EMAIL_USER,
        to: email,
        subject: 'Web Shortcut Request Approved!',
        text: `Hello,\n\nYour request to add the shortcut "${name}" (${link}) has been accepted by the administrator and is now visible in the App Library.\n\nBest regards,\nWeb App Library Admin`
      };

      transporter.sendMail(mailOptions, (error, info) => {
        if (error) {
          console.error('Approval notification email failed:', error.message);
        } else {
          console.log('Approval notification email sent:', info.response);
        }
      });
    }

    res.json({ message: 'Shortcut request approved successfully and email sent' });
  } catch (err) {
    console.error('Approve app error:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// Reject app request (requires Admin auth)
app.post('/api/pending-apps/:id/reject', verifyAdminToken, (req, res) => {
  const { id } = req.params;
  const { rejectionMessage } = req.body;

  if (!rejectionMessage) {
    return res.status(400).json({ error: 'Rejection message reason is required' });
  }

  try {
    const result = rejectPendingApp(id);
    if (!result) {
      return res.status(404).json({ error: 'Request not found' });
    }

    const { email, name, link } = result;

    // Send Rejection Email if email provided
    if (email && process.env.EMAIL_USER && process.env.EMAIL_PASS) {
      const mailOptions = {
        from: process.env.EMAIL_USER,
        to: email,
        subject: 'Web Shortcut Request Status Update',
        text: `Hello,\n\nYour request to add the shortcut "${name}" (${link}) has been rejected due to the following issues:\n\n${rejectionMessage}\n\nBest regards,\nWeb App Library Admin`
      };

      transporter.sendMail(mailOptions, (error, info) => {
        if (error) {
          console.error('Rejection notification email failed:', error.message);
        } else {
          console.log('Rejection notification email sent:', info.response);
        }
      });
    }

    res.json({ message: 'Shortcut request rejected successfully and email sent' });
  } catch (err) {
    console.error('Reject app error:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// JSON 404 handler for unmatched API routes
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Serve frontend SPA for unmatched paths
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// Express JSON error middleware (including Multer upload errors)
app.use((err, req, res, _next) => {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: err.message });
  }
  if (err && typeof err.message === 'string' && err.message.includes('Only images are allowed')) {
    return res.status(400).json({ error: err.message });
  }
  console.error('Unhandled error:', err?.message || err);
  const status = err?.statusCode && err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 500;
  return res.status(status).json({ error: status < 500 && err?.message ? err.message : 'Server error' });
});

// Initialize file storage & start server (fail closed if storage/auth initialization fails)
export const startServer = async () => {
  await initStorage();
  return app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
};

const isMainModule = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMainModule && process.env.NODE_ENV !== 'test') {
  startServer();
}

export { app };
export default app;
