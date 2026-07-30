import knex, { Knex } from 'knex';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config();

const config: Knex.Config = {
  client: 'pg',
  connection: process.env.DATABASE_URL,
  pool: { min: 0, max: 10 },
  migrations: {
    directory: path.join(__dirname, '..', 'migrations'),
    extension: 'ts',
    loadExtensions: ['.ts'],
  },
};

const db = knex(config);
export default db;