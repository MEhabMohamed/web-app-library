import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import jwt from 'jsonwebtoken';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'web-app-library-int-'));
const tempDataFile = path.join(tempDir, 'web-app.integration.json');
const tempAdminAuthFile = path.join(tempDir, 'admin-auth.integration.json');
process.env.DATA_FILE_PATH = tempDataFile;
process.env.ADMIN_AUTH_FILE_PATH = tempAdminAuthFile;
process.env.JWT_SECRET = 'test_jwt_secret_key_for_integration_tests';

const { app, startServer } = await import('../../server/index.js');

function request(port, method, reqPath, { headers = {}, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body !== null ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: reqPath,
        method,
        headers: {
          ...(payload
            ? {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(payload),
              }
            : {}),
          ...headers,
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          let json = null;
          try {
            json = JSON.parse(raw);
          } catch {
            // non-JSON
          }
          resolve({ status: res.statusCode, headers: res.headers, raw, json });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

describe('web-app-library API integration', () => {
  let server;
  let port;

  beforeAll(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    port = server.address().port;
  });

  afterAll(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
      server = null;
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  test('GET /api/apps returns 200 and an array', async () => {
    const res = await request(port, 'GET', '/api/apps');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.json)).toBe(true);
  });

  test('GET /api/unknown returns JSON 404', async () => {
    const res = await request(port, 'GET', '/api/unknown');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.json).toEqual({ error: 'Not found' });
  });

  test('PUT /api/apps/reorder is NOT shadowed by PUT /api/apps/:id', async () => {
    // Without admin token -> 401 (not 400 "Name and link are required")
    const unauthRes = await request(port, 'PUT', '/api/apps/reorder', {
      body: { orders: [] },
    });
    expect(unauthRes.status).toBe(401);
    expect(unauthRes.json.error).toMatch(/No token provided/i);

    // With valid admin token -> 200 reorder success (confirming reorder handler runs, not :id)
    const token = jwt.sign({ admin: true }, process.env.JWT_SECRET, { expiresIn: '1h' });
    const authRes = await request(port, 'PUT', '/api/apps/reorder', {
      headers: { Authorization: `Bearer ${token}` },
      body: { orders: [] },
    });
    expect(authRes.status).toBe(200);
    expect(authRes.json).toEqual({ message: 'Apps reordered successfully' });
  });

  test('POST /api/auth/login fails closed with 500 when JWT_SECRET is unset', async () => {
    const prev = process.env.JWT_SECRET;
    delete process.env.JWT_SECRET;
    try {
      const res = await request(port, 'POST', '/api/auth/login', {
        body: { password: 'any-password' },
      });
      expect(res.status).toBe(500);
    } finally {
      process.env.JWT_SECRET = prev;
    }
  });

  test('startServer rejects instead of listening when admin auth cannot initialize', async () => {
    const prevPass = process.env.ADMIN_PASSWORD;
    delete process.env.ADMIN_PASSWORD;
    if (fs.existsSync(tempAdminAuthFile)) fs.unlinkSync(tempAdminAuthFile);
    if (fs.existsSync(tempDataFile)) fs.unlinkSync(tempDataFile);
    try {
      await expect(startServer()).rejects.toThrow(/ADMIN_PASSWORD/i);
    } finally {
      if (prevPass !== undefined) process.env.ADMIN_PASSWORD = prevPass;
    }
  });
});
