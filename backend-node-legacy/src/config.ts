/** Settings read from environment variables (see .env.example). The password is never hard-coded. */
export interface DbConfig {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  schema: string;
  ssl: boolean;
}

export function dbConfig(env: NodeJS.ProcessEnv = process.env): DbConfig {
  return {
    host: env.DB_HOST ?? '',
    port: Number(env.DB_PORT) || 5432,
    database: env.DB_NAME ?? 'your_database',
    user: env.DB_USER ?? 'your_user',
    password: env.DB_PASSWORD ?? '',
    schema: env.DB_SCHEMA ?? 'PO_SAMPLE',
    ssl: (env.DB_SSL ?? 'true').toLowerCase() !== 'false',
  };
}

/** Names the settings that are still empty. */
export function missingDbSettings(c: DbConfig): string[] {
  const missing: string[] = [];
  if (!c.host) missing.push('DB_HOST');
  if (!c.password) missing.push('DB_PASSWORD');
  return missing;
}

export type StorageMode = 'memory' | 'postgres';

/**
 * Where data is kept. Choose with STORAGE=memory|postgres in .env,
 * or on the command line: npm run dev:memory / npm run dev:db (a flag wins over .env).
 */
export function storageMode(
  env: NodeJS.ProcessEnv = process.env,
  argv: string[] = process.argv,
): StorageMode {
  const flag = argv.find((a) => a.startsWith('--storage='))?.split('=')[1];
  const v = (flag ?? env.STORAGE ?? 'memory').toLowerCase();
  if (v === 'memory') return 'memory';
  if (v === 'postgres' || v === 'db') return 'postgres';
  throw new Error(`STORAGE must be "memory" or "postgres" (got "${v}")`);
}
