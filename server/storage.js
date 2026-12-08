import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_FILE_PATH = process.env.DATA_FILE_PATH 
  ? path.resolve(process.env.DATA_FILE_PATH)
  : path.join(__dirname, '../web-app.json');

function getAdminAuthFilePath() {
  return process.env.ADMIN_AUTH_FILE_PATH
    ? path.resolve(process.env.ADMIN_AUTH_FILE_PATH)
    : path.join(__dirname, '../data/admin-auth.json');
}

export function getAdminPasswordHash() {
  try {
    const authPath = getAdminAuthFilePath();
    if (!fs.existsSync(authPath)) {
      return null;
    }
    const parsed = JSON.parse(fs.readFileSync(authPath, 'utf8'));
    return typeof parsed.admin_password === 'string' && parsed.admin_password.trim()
      ? parsed.admin_password
      : null;
  } catch (err) {
    console.error('Error reading admin auth file:', err.message);
    return null;
  }
}

export function setAdminPasswordHash(hash) {
  const authPath = getAdminAuthFilePath();
  const dir = path.dirname(authPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tempPath = `${authPath}.tmp.${Date.now()}.${crypto.randomBytes(6).toString('hex')}`;
  const payload = JSON.stringify(
    { admin_password: hash, updated_at: new Date().toISOString() },
    null,
    2
  );
  fs.writeFileSync(tempPath, payload, { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tempPath, authPath);
}

// Helper to safely read JSON store
export function readData() {
  try {
    if (!fs.existsSync(DATA_FILE_PATH)) {
      return {
        settings: {},
        apps: [],
        pending_apps: []
      };
    }
    const raw = fs.readFileSync(DATA_FILE_PATH, 'utf8');
    const data = JSON.parse(raw);
    return {
      settings: data.settings || {},
      apps: Array.isArray(data.apps) ? data.apps : [],
      pending_apps: Array.isArray(data.pending_apps) ? data.pending_apps : []
    };
  } catch (err) {
    console.error('Error reading storage file:', err.message);
    return {
      settings: {},
      apps: [],
      pending_apps: []
    };
  }
}

// Helper to safely write JSON store atomically
export function writeData(data) {
  const dir = path.dirname(DATA_FILE_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tempPath = `${DATA_FILE_PATH}.tmp.${Date.now()}.${crypto.randomBytes(6).toString('hex')}`;
  const serialized = JSON.stringify(data, null, 2);
  fs.writeFileSync(tempPath, serialized, 'utf8');
  fs.renameSync(tempPath, DATA_FILE_PATH);
}

// Generate the next auto-incrementing unique ID across apps and pending_apps
function getNextId(data) {
  const appIds = data.apps.map(a => Number(a.id) || 0);
  const pendingIds = data.pending_apps.map(a => Number(a.id) || 0);
  const maxId = Math.max(0, ...appIds, ...pendingIds);
  return maxId + 1;
}

// Initialize storage structure and seed admin password if not present
export async function initStorage() {
  console.log(`Initializing file storage at: ${DATA_FILE_PATH}`);
  const data = readData();

  let modified = false;

  if (!data.settings) {
    data.settings = {};
    modified = true;
  }

  if (data.settings.admin_password) {
    if (!getAdminPasswordHash()) {
      setAdminPasswordHash(data.settings.admin_password);
    }
    delete data.settings.admin_password;
    modified = true;
  }

  if (!getAdminPasswordHash()) {
    const initialPassword = process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim();
    if (!initialPassword) {
      throw new Error('ADMIN_PASSWORD environment variable is required to initialize admin credentials');
    }
    console.log('Seeding initial admin password in separate auth storage...');
    const salt = await bcrypt.genSalt(10);
    const hashed = await bcrypt.hash(initialPassword, salt);
    setAdminPasswordHash(hashed);
  }

  if (!Array.isArray(data.apps)) {
    data.apps = [];
    modified = true;
  }

  if (!Array.isArray(data.pending_apps)) {
    data.pending_apps = [];
    modified = true;
  }

  if (modified || !fs.existsSync(DATA_FILE_PATH)) {
    writeData(data);
    console.log('Storage initialized and saved successfully.');
  } else {
    console.log(`Storage loaded with ${data.apps.length} apps and ${data.pending_apps.length} pending apps.`);
  }
}

// Settings methods
export function getSetting(key) {
  const data = readData();
  return data.settings ? data.settings[key] : null;
}

export function setSetting(key, value) {
  const data = readData();
  if (!data.settings) data.settings = {};
  data.settings[key] = value;
  writeData(data);
}

// Apps methods
export function getApps() {
  const data = readData();
  // Return apps sorted by position ascending (or lowercase name fallback)
  return [...data.apps].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
}

export function addApp({ name, link, thumbnail, email, isRequestAdmin }) {
  const data = readData();
  const newId = getNextId(data);

  if (isRequestAdmin) {
    const maxPos = data.apps.reduce((max, a) => Math.max(max, a.position ?? -1), -1);
    const newApp = {
      id: newId,
      name,
      link,
      thumbnail,
      position: maxPos + 1,
      created_at: new Date().toISOString()
    };
    data.apps.push(newApp);
    writeData(data);
    return { isPending: false, app: newApp };
  } else {
    const pendingApp = {
      id: newId,
      name,
      link,
      thumbnail,
      email,
      created_at: new Date().toISOString()
    };
    data.pending_apps.push(pendingApp);
    writeData(data);
    return { isPending: true, app: pendingApp };
  }
}

export function updateApp(id, { name, link, thumbnail }) {
  const data = readData();
  const targetId = Number(id);
  const index = data.apps.findIndex(a => Number(a.id) === targetId);

  if (index === -1) {
    return null;
  }

  data.apps[index].name = name;
  data.apps[index].link = link;
  if (thumbnail) {
    data.apps[index].thumbnail = thumbnail;
  }

  writeData(data);
  return data.apps[index];
}

export function reorderApps(orders) {
  const data = readData();
  const orderMap = new Map();
  for (const item of orders) {
    orderMap.set(Number(item.id), Number(item.position));
  }

  for (const app of data.apps) {
    if (orderMap.has(Number(app.id))) {
      app.position = orderMap.get(Number(app.id));
    }
  }

  data.apps.sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  writeData(data);
  return true;
}

export function deleteApp(id) {
  const data = readData();
  const targetId = Number(id);
  const index = data.apps.findIndex(a => Number(a.id) === targetId);

  if (index === -1) {
    return null;
  }

  const [deleted] = data.apps.splice(index, 1);
  const deletedPos = deleted.position ?? 0;

  // Re-adjust subsequent positions
  for (const app of data.apps) {
    if ((app.position ?? 0) > deletedPos) {
      app.position -= 1;
    }
  }

  writeData(data);
  return deleted;
}

// Pending Apps methods
export function getPendingApps() {
  const data = readData();
  return [...data.pending_apps].sort((a, b) => new Date(a.created_at || 0) - new Date(b.created_at || 0));
}

export function approvePendingApp(id) {
  const data = readData();
  const targetId = Number(id);
  const index = data.pending_apps.findIndex(a => Number(a.id) === targetId);

  if (index === -1) {
    return null;
  }

  const [pending] = data.pending_apps.splice(index, 1);
  const maxPos = data.apps.reduce((max, a) => Math.max(max, a.position ?? -1), -1);

  const approvedApp = {
    id: pending.id,
    name: pending.name,
    link: pending.link,
    thumbnail: pending.thumbnail,
    position: maxPos + 1,
    created_at: new Date().toISOString()
  };

  data.apps.push(approvedApp);
  writeData(data);

  return { approvedApp, email: pending.email, name: pending.name, link: pending.link };
}

export function rejectPendingApp(id) {
  const data = readData();
  const targetId = Number(id);
  const index = data.pending_apps.findIndex(a => Number(a.id) === targetId);

  if (index === -1) {
    return null;
  }

  const [pending] = data.pending_apps.splice(index, 1);
  writeData(data);

  return { rejectedApp: pending, email: pending.email, name: pending.name, link: pending.link };
}

export function checkStorageStatus() {
  try {
    const exists = fs.existsSync(DATA_FILE_PATH);
    return { databaseConnected: true, storageConnected: true, mode: 'file_storage', fileExists: exists };
  } catch (err) {
    return { databaseConnected: false, storageConnected: false, error: err.message };
  }
}
