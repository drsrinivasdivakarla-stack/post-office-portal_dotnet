import pg from 'pg';
import { createApp } from './app.js';
import { dbConfig, missingDbSettings, storageMode } from './config.js';
import { DataStore } from './application/ports/data-store.js';
import { MemoryStore } from './infrastructure/memory/memory-store.js';
import { PgPoolDb, PgStore } from './infrastructure/postgres/pgstore.js';
import { seed, Store } from './infrastructure/memory/store.js';

async function createStore(): Promise<DataStore> {
  if (storageMode() === 'memory') {
    const store = new Store();
    seed(store); // demo data, lost on restart
    return new MemoryStore(store);
  }
  const c = dbConfig();
  const missing = missingDbSettings(c);
  if (missing.length)
    throw new Error(
      `STORAGE=postgres needs ${missing.join(' and ')} in backend/.env`,
    );
  const pool = new pg.Pool({
    host: c.host,
    port: c.port,
    database: c.database,
    user: c.user,
    password: c.password,
    ssl: c.ssl ? { rejectUnauthorized: false } : false,
    max: 10,
  });
  return new PgStore(new PgPoolDb(pool), c.schema);
}

try {
  const store = await createStore();
  await store.init();
  const port = Number(process.env.PORT) || 3000;
  createApp(store).listen(port, () =>
    console.log(
      `API on http://localhost:${port}/api  (storage: ${store.mode})`,
    ),
  );
} catch (e) {
  console.error('Could not start:', (e as Error).message);
  process.exit(1);
}
