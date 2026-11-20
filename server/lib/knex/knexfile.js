import path from 'path';
import { fileURLToPath } from 'url';
import { env } from '../config/env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const knexConfig = {
  client: 'pg',
  connection: {
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    database: env.db.database,
  },
  pool: { min: 1, max: 10 },
  migrations: {
    directory: path.resolve(__dirname, '../../migrations'),
    extension: 'js',
    tableName: 'knex_migrations',
  },
};

export default knexConfig;

