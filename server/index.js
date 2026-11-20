<<<<<<< Updated upstream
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
import { setupTables, query } from './db.js';
import { verifyAdminToken } from './middleware.js';

dotenv.config();

const JWT_SECRET = process.env.JWT_SECRET || 'web_app_library_jwt_secret_key_2026_antigravity!';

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
    const result = await query("SELECT value FROM settings WHERE key = 'admin_password'");
    if (result.rowCount === 0) {
      return res.status(500).json({ error: 'Admin settings not initialized' });
    }

    const hashedPassword = result.rows[0].value;
    const isMatch = await bcrypt.compare(password, hashedPassword);
    if (!isMatch) {
      return res.status(401).json({ error: 'Incorrect passcode' });
    }

    const token = jwt.sign({ admin: true }, JWT_SECRET, { expiresIn: '24h' });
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
    const result = await query("SELECT value FROM settings WHERE key = 'admin_password'");
    const hashedPassword = result.rows[0].value;

    const isMatch = await bcrypt.compare(currentPassword, hashedPassword);
    if (!isMatch) {
      return res.status(400).json({ error: 'Incorrect current passcode' });
    }

    const salt = await bcrypt.genSalt(10);
    const newHash = await bcrypt.hash(newPassword, salt);
    await query("UPDATE settings SET value = $1 WHERE key = 'admin_password'", [newHash]);

    res.json({ message: 'Passcode changed successfully' });
  } catch (err) {
    console.error('Change password error:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// Database connection status check
app.get('/api/status', async (req, res) => {
  try {
    await query("SELECT 1");
    res.json({ databaseConnected: true });
  } catch (err) {
    res.json({ databaseConnected: false });
  }
});

// Get Apps
app.get('/api/apps', async (req, res) => {
  try {
    const result = await query("SELECT * FROM apps ORDER BY LOWER(name) ASC");
    res.json(result.rows);
  } catch (err) {
    console.error('Get apps error (falling back to defaults):', err.message);
    // Return standard default apps for demo mode when database is offline
    res.json([
      { id: -1, name: "Google", link: "https://google.com", thumbnail: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=128&h=128&fit=crop&q=80", position: 0 },
      { id: -2, name: "GitHub", link: "https://github.com", thumbnail: "https://images.unsplash.com/photo-1618401471353-b98afee0b2eb?w=128&h=128&fit=crop&q=80", position: 1 },
      { id: -3, name: "YouTube", link: "https://youtube.com", thumbnail: "https://images.unsplash.com/photo-1611162617213-7d7a39e9b1d7?w=128&h=128&fit=crop&q=80", position: 2 }
    ]);
  }
});

// Add App
app.post('/api/apps', upload.single('thumbnailFile'), async (req, res) => {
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
      jwt.verify(token, JWT_SECRET);
      isRequestAdmin = true;
    } catch (err) {
      // Invalid token, treat as guest suggestions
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
    if (isRequestAdmin) {
      // Direct insertion for logged-in Admin
      const posResult = await query("SELECT COALESCE(MAX(position), -1) as max_pos FROM apps");
      const newPosition = posResult.rows[0].max_pos + 1;

      const insertResult = await query(
        "INSERT INTO apps (name, link, thumbnail, position) VALUES ($1, $2, $3, $4) RETURNING *",
        [name, link, thumbnail, newPosition]
      );

      res.status(201).json(insertResult.rows[0]);
    } else {
      // Add to pending moderation list for non-logged user
      const insertResult = await query(
        "INSERT INTO pending_apps (name, link, thumbnail, email) VALUES ($1, $2, $3, $4) RETURNING *",
        [name, link, thumbnail, email]
      );

      res.status(201).json({ status: 'pending', data: insertResult.rows[0] });
    }
  } catch (err) {
    console.error('Add app error:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// Edit App shortcut details (requires Admin auth)
app.put('/api/apps/:id', verifyAdminToken, upload.single('thumbnailFile'), async (req, res) => {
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
    let updateResult;
    if (thumbnail) {
      updateResult = await query(
        "UPDATE apps SET name = $1, link = $2, thumbnail = $3 WHERE id = $4 RETURNING *",
        [name, link, thumbnail, id]
      );
    } else {
      updateResult = await query(
        "UPDATE apps SET name = $1, link = $2 WHERE id = $3 RETURNING *",
        [name, link, id]
      );
    }

    if (updateResult.rowCount === 0) {
      return res.status(404).json({ error: 'App not found' });
    }

    res.json(updateResult.rows[0]);
  } catch (err) {
    console.error('Update app error:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// Reorder Apps
app.put('/api/apps/reorder', verifyAdminToken, async (req, res) => {
  const { orders } = req.body; // Array of { id, position }
  if (!orders || !Array.isArray(orders)) {
    return res.status(400).json({ error: 'Invalid reorder body' });
  }

  try {
    await query("BEGIN");
    for (const item of orders) {
      await query("UPDATE apps SET position = $1 WHERE id = $2", [item.position, item.id]);
    }
    await query("COMMIT");
    res.json({ message: 'Apps reordered successfully' });
  } catch (err) {
    await query("ROLLBACK");
    console.error('Reorder error:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// Delete App
app.delete('/api/apps/:id', verifyAdminToken, async (req, res) => {
  const { id } = req.params;

  try {
    const checkRes = await query("SELECT position, thumbnail FROM apps WHERE id = $1", [id]);
    if (checkRes.rowCount === 0) {
      return res.status(404).json({ error: 'App not found' });
    }

    const { position, thumbnail } = checkRes.rows[0];

    // Delete from DB
    await query("DELETE FROM apps WHERE id = $1", [id]);

    // Re-adjust subsequent positions
    await query("UPDATE apps SET position = position - 1 WHERE position > $1", [position]);

    // Clean up local thumbnail upload if applicable
    if (thumbnail.startsWith('/uploads/')) {
      const filename = thumbnail.replace('/uploads/', '');
      const filePath = path.join(uploadDir, filename);
      if (fs.existsSync(filePath)) {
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
app.get('/api/pending-apps', verifyAdminToken, async (req, res) => {
  try {
    const result = await query("SELECT * FROM pending_apps ORDER BY created_at ASC");
    res.json(result.rows);
  } catch (err) {
    console.error('Get pending apps error:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// Approve app request (requires Admin auth)
app.post('/api/pending-apps/:id/approve', verifyAdminToken, async (req, res) => {
  const { id } = req.params;

  try {
    const checkRes = await query("SELECT * FROM pending_apps WHERE id = $1", [id]);
    if (checkRes.rowCount === 0) {
      return res.status(404).json({ error: 'Request not found' });
    }

    const { name, link, thumbnail, email } = checkRes.rows[0];

    // Get position to append
    const posResult = await query("SELECT COALESCE(MAX(position), -1) as max_pos FROM apps");
    const newPosition = posResult.rows[0].max_pos + 1;

    // Insert into apps table
    await query(
      "INSERT INTO apps (name, link, thumbnail, position) VALUES ($1, $2, $3, $4)",
      [name, link, thumbnail, newPosition]
    );

    // Delete from pending table
    await query("DELETE FROM pending_apps WHERE id = $1", [id]);

    // Send Acceptance Email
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

    res.json({ message: 'Shortcut request approved successfully and email sent' });
  } catch (err) {
    console.error('Approve app error:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// Reject app request (requires Admin auth)
app.post('/api/pending-apps/:id/reject', verifyAdminToken, async (req, res) => {
  const { id } = req.params;
  const { rejectionMessage } = req.body;

  if (!rejectionMessage) {
    return res.status(400).json({ error: 'Rejection message reason is required' });
  }

  try {
    const checkRes = await query("SELECT * FROM pending_apps WHERE id = $1", [id]);
    if (checkRes.rowCount === 0) {
      return res.status(404).json({ error: 'Request not found' });
    }

    const { name, link, email } = checkRes.rows[0];

    // Delete from pending table
    await query("DELETE FROM pending_apps WHERE id = $1", [id]);

    // Send Rejection Email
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

    res.json({ message: 'Shortcut request rejected successfully and email sent' });
  } catch (err) {
    console.error('Reject app error:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// Serve frontend SPA for unmatched paths
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// Initialize database setup & start server
const startServer = async () => {
=======
import { createApp } from './app.js';
import { env } from './lib/config/env.js';
import { logger } from './lib/logger/logger.js';
import { initStorage } from './storage.js';

async function startServer() {
>>>>>>> Stashed changes
  try {
    await setupTables();
  } catch (err) {
<<<<<<< Updated upstream
    console.error('Database setup failed. Running in degraded mode:', err.message);
=======
    logger.error('Storage setup failed', { error: err.message });
>>>>>>> Stashed changes
  }

  const app = createApp();
  const server = app.listen(env.port, () => {
    logger.info('Web App Library server started', { port: env.port, env: env.nodeEnv });
  });

  const shutdown = (signal) => {
    logger.info('Graceful shutdown initiated', { signal });
    server.close(() => process.exit(0));
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer();
