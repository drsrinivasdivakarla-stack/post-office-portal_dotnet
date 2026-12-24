// Creates the tables in PostgreSQL: npm run db:init            (schema + master data)
//                                   npm run db:init -- --sample (also demo data)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { dbConfig, missingDbSettings } from '../src/config.js';

const cfg = dbConfig();
const missing = missingDbSettings(cfg);
if (missing.length) {
  console.error(`Fill in ${missing.join(' and ')} in backend/.env first.`);
  process.exit(1);
}

const files = ['01_schema.sql', '02_master_data.sql'];
if (process.argv.includes('--sample')) files.push('03_sample_data.sql');

const client = new pg.Client({
  host: cfg.host, port: cfg.port, database: cfg.database, user: cfg.user, password: cfg.password,
  ssl: cfg.ssl ? { rejectUnauthorized: false } : false,
});

try {
  await client.connect();
  for (const f of files) {
    console.log(`Running ${f} ...`);
    await client.query(readFileSync(join(import.meta.dirname, '..', 'db', f), 'utf8'));
  }
  const { rows } = await client.query(
    'SELECT table_name FROM information_schema.tables WHERE table_schema = $1 ORDER BY table_name', [cfg.schema]);
  console.log(`Done. Tables in "${cfg.schema}": ${rows.map((r) => r.table_name).join(', ')}`);
} catch (e) {
  console.error('Failed:', (e as Error).message);
  process.exitCode = 1;
} finally {
  await client.end();
}
