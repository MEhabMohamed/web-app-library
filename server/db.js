import pg from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'Jj@909090',
};

const dbName = process.env.DB_DATABASE || 'web_app_library_db';

async function initDatabase() {
  // If connection is via DATABASE_URL, skip creating database as it should already exist
  if (process.env.DATABASE_URL) {
    console.log('Using DATABASE_URL connection. Skipping database check/creation step.');
    return;
  }

  // Connect to default 'postgres' database to check/create the target database
  const client = new pg.Client({
    ...dbConfig,
    database: 'postgres'
  });

  try {
    await client.connect();
    
    // Check if target database exists
    const res = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
    if (res.rowCount === 0) {
      console.log(`Database "${dbName}" does not exist. Creating...`);
      // Run raw CREATE DATABASE query
      await client.query(`CREATE DATABASE "${dbName}"`);
      console.log(`Database "${dbName}" created successfully.`);
    } else {
      console.log(`Database "${dbName}" already exists.`);
    }
  } catch (err) {
    console.error('Error checking/creating database:', err.message);
  } finally {
    await client.end();
  }
}

// Pool connected to the target database
const isProduction = process.env.NODE_ENV === 'production';
const isUnixSocket = dbConfig.host && dbConfig.host.startsWith('/');

const sslConfig = (isProduction || process.env.DB_SSL === 'true') && !isUnixSocket
  ? { rejectUnauthorized: false }
  : false;

const poolConfig = process.env.DATABASE_URL
  ? {
      connectionString: process.env.DATABASE_URL,
      ssl: isProduction || process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false
    }
  : {
      ...dbConfig,
      database: dbName,
      ssl: sslConfig
    };

const pool = new pg.Pool(poolConfig);

export const query = (text, params) => pool.query(text, params);

export async function setupTables() {
  await initDatabase();

  const client = await pool.connect();
  try {
    console.log('Initializing database tables...');
    const schemaPath = path.join(__dirname, '../schema.sql');
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    await client.query(schemaSql);
    console.log('Tables initialized successfully.');

    // Seed admin password if not exists
    const adminCheck = await client.query("SELECT * FROM settings WHERE key = 'admin_password'");
    if (adminCheck.rowCount === 0) {
      console.log('Seeding initial admin password...');
      const initialPassword = process.env.ADMIN_PASSWORD || 'Domm@9090';
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(initialPassword, salt);
      await client.query("INSERT INTO settings (key, value) VALUES ('admin_password', $1)", [hashedPassword]);
      console.log('Admin password seeded successfully.');
    }
  } catch (err) {
    console.error('Error initializing tables:', err.message);
    throw err;
  } finally {
    client.release();
  }
}

export default pool;
