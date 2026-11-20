import bcrypt from 'bcryptjs';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { db, runMigrations, closeKnex } from '../lib/knex/knex.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '../..');

const SEEDED_USERS = [
  { name: 'Library Admin', email: 'admin.ops@weblibrary.local', password: 'Wal!Admin#2026$T6', role: 'admin' },
  { name: 'Library Reviewer', email: 'reviewer.ops@weblibrary.local', password: 'Wal!Rev#2026$Y3', role: 'reviewer' },
  { name: 'Library Member', email: 'member.ops@weblibrary.local', password: 'Wal!Mem#2026$U9', role: 'member' },
];

async function seedUsers() {
  await runMigrations();
  await db('users').whereIn('email', SEEDED_USERS.map((u) => u.email)).del();
  for (const u of SEEDED_USERS) {
    const hash = await bcrypt.hash(u.password, 12);
    await db('users').insert({ name: u.name, email: u.email, password_hash: hash, role: u.role });
  }
  const md = [
    '# Seeded Users — `web-app-library`',
    '',
    '> **DO NOT COMMIT THIS FILE.** Listed in `.gitignore`.',
    '',
    '| Role | Name | Email | Password |',
    '|---|---|---|---|',
    ...SEEDED_USERS.map((u) => `| \`${u.role}\` | ${u.name} | \`${u.email}\` | \`${u.password}\` |`),
    '',
  ].join('\n');
  fs.writeFileSync(path.join(ROOT, 'SEEDED_USERS.md'), md, 'utf8');
  console.log(`Seeded ${SEEDED_USERS.length} users for web-app-library`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  seedUsers().then(() => closeKnex()).catch(async (e) => { console.error(e.message); await closeKnex(); process.exit(1); });
}

