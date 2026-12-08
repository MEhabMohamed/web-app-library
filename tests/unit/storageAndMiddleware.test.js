import fs from 'fs';
import os from 'os';
import path from 'path';
import jwt from 'jsonwebtoken';
import { jest } from '@jest/globals';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'web-app-library-unit-'));
const tempDataFile = path.join(tempDir, 'web-app.test.json');
const tempAdminAuthFile = path.join(tempDir, 'admin-auth.test.json');
process.env.DATA_FILE_PATH = tempDataFile;
process.env.ADMIN_AUTH_FILE_PATH = tempAdminAuthFile;
process.env.JWT_SECRET = 'test_jwt_secret_key_for_unit_tests';

const storage = await import('../../server/storage.js');
const { verifyAdminToken } = await import('../../server/middleware.js');

afterAll(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('server/storage.js', () => {
  beforeEach(() => {
    if (fs.existsSync(tempDataFile)) fs.unlinkSync(tempDataFile);
    if (fs.existsSync(tempAdminAuthFile)) fs.unlinkSync(tempAdminAuthFile);
  });

  test('adds admin and pending apps, updates, reorders, approves, and deletes cleanly', () => {
    const first = storage.addApp({
      name: 'Alpha',
      link: 'https://alpha.example.com',
      thumbnail: 'https://img/a.png',
      isRequestAdmin: true,
    });
    expect(first.isPending).toBe(false);
    expect(first.app.position).toBe(0);

    const second = storage.addApp({
      name: 'Beta',
      link: 'https://beta.example.com',
      thumbnail: 'https://img/b.png',
      isRequestAdmin: true,
    });
    expect(second.app.position).toBe(1);

    // Reorder: swap Beta (0) before Alpha (1)
    storage.reorderApps([
      { id: second.app.id, position: 0 },
      { id: first.app.id, position: 1 },
    ]);
    const ordered = storage.getApps();
    expect(ordered.map((a) => a.name)).toEqual(['Beta', 'Alpha']);

    // Update Alpha
    const updated = storage.updateApp(first.app.id, {
      name: 'Alpha Updated',
      link: 'https://alpha2.example.com',
      thumbnail: '',
    });
    expect(updated.name).toBe('Alpha Updated');
    expect(updated.thumbnail).toBe('https://img/a.png');

    // Guest submission goes to pending queue and can be approved
    const guest = storage.addApp({
      name: 'Gamma',
      link: 'https://gamma.example.com',
      thumbnail: 'https://img/g.png',
      email: 'user@example.com',
      isRequestAdmin: false,
    });
    expect(guest.isPending).toBe(true);
    expect(storage.getPendingApps()).toHaveLength(1);

    const approved = storage.approvePendingApp(guest.app.id);
    expect(approved.approvedApp.name).toBe('Gamma');
    expect(storage.getPendingApps()).toHaveLength(0);
    expect(storage.getApps()).toHaveLength(3);

    // Delete Beta and verify subsequent positions shift down
    const deleted = storage.deleteApp(second.app.id);
    expect(deleted.name).toBe('Beta');
    const remaining = storage.getApps();
    expect(remaining.map((a) => [a.name, a.position])).toEqual([
      ['Alpha Updated', 0],
      ['Gamma', 1],
    ]);
  });

  test('getSetting and setSetting persist settings to the JSON file', () => {
    storage.setSetting('theme', 'dark');
    expect(storage.getSetting('theme')).toBe('dark');
    expect(storage.checkStorageStatus()).toEqual(
      expect.objectContaining({ databaseConnected: true, storageConnected: true, fileExists: true })
    );
  });

  test('initStorage migrates legacy settings.admin_password out of web-app.json into ADMIN_AUTH_FILE_PATH', async () => {
    const legacyHash = '$2a$10$WjGXzanTAPYZXS39VxLxCOPtoLw/bvoV7e3ILUctyCMZ5/qGrfMDa';
    fs.writeFileSync(
      tempDataFile,
      JSON.stringify({
        settings: { admin_password: legacyHash, theme: 'glass' },
        apps: [{ id: 1, name: 'KeepMe', link: 'https://keep.example.com', thumbnail: 't', position: 0 }],
        pending_apps: [],
      }),
      'utf8'
    );

    await storage.initStorage();

    expect(storage.getAdminPasswordHash()).toBe(legacyHash);
    const savedCatalog = JSON.parse(fs.readFileSync(tempDataFile, 'utf8'));
    expect(savedCatalog.settings.admin_password).toBeUndefined();
    expect(savedCatalog.settings.theme).toBe('glass');
    expect(savedCatalog.apps).toHaveLength(1);
    expect(savedCatalog.apps[0].name).toBe('KeepMe');
  });

  test('initStorage throws when no admin hash exists and ADMIN_PASSWORD is unset (never seeds Domm@9090)', async () => {
    const prev = process.env.ADMIN_PASSWORD;
    delete process.env.ADMIN_PASSWORD;
    try {
      await expect(storage.initStorage()).rejects.toThrow(/ADMIN_PASSWORD/i);
    } finally {
      if (prev !== undefined) process.env.ADMIN_PASSWORD = prev;
    }
  });
});

describe('server/middleware.js verifyAdminToken', () => {
  function mockRes() {
    return {
      statusCode: 200,
      body: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.body = payload;
        return this;
      },
    };
  }

  test('returns 401 when Authorization header is missing', () => {
    const res = mockRes();
    const next = jest.fn();
    verifyAdminToken({ headers: {} }, res, next);
    expect(res.statusCode).toBe(401);
    expect(res.body.error).toMatch(/No token provided/i);
    expect(next).not.toHaveBeenCalled();
  });

  test('returns 403 when token is invalid', () => {
    const res = mockRes();
    const next = jest.fn();
    verifyAdminToken({ headers: { authorization: 'Bearer invalid.token.here' } }, res, next);
    expect(res.statusCode).toBe(403);
    expect(res.body.error).toMatch(/Invalid or expired token/i);
    expect(next).not.toHaveBeenCalled();
  });

  test('attaches req.admin and calls next() for a valid token', () => {
    const token = jwt.sign({ admin: true }, process.env.JWT_SECRET, { expiresIn: '1h' });
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = mockRes();
    const next = jest.fn();
    verifyAdminToken(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(req.admin).toEqual(expect.objectContaining({ admin: true }));
  });

  test('returns 500 when JWT_SECRET is unset instead of using a hardcoded fallback secret', () => {
    const prev = process.env.JWT_SECRET;
    delete process.env.JWT_SECRET;
    try {
      const forgedWithOldFallback = jwt.sign(
        { admin: true },
        'web_app_library_jwt_secret_key_2026_antigravity!',
        { expiresIn: '1h' }
      );
      const req = { headers: { authorization: `Bearer ${forgedWithOldFallback}` } };
      const res = mockRes();
      const next = jest.fn();
      verifyAdminToken(req, res, next);
      expect(res.statusCode).toBe(500);
      expect(next).not.toHaveBeenCalled();
    } finally {
      process.env.JWT_SECRET = prev;
    }
  });
});
