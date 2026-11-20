import knex from 'knex';
import { knexConfig } from './knexfile.js';

export const db = knex(knexConfig);
export const runMigrations = () => db.migrate.latest();
export const closeKnex = () => db.destroy();

