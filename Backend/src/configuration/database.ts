import { createRequire } from 'node:module';

export type DatabaseSettings = {
  host: string;
  port: number;
  username: string;
  password: string;
  database: string;
  ssl: false | { rejectUnauthorized: true };
};

export function databaseSettings(env: Record<string, unknown>): DatabaseSettings {
  const url = typeof env.DATABASE_URL === 'string' && env.DATABASE_URL ? new URL(env.DATABASE_URL) : null;
  const text = (key: string, fallback: string) => {
    const value = env[key];
    return typeof value === 'string' && value.length > 0 ? value : fallback;
  };
  const host = text('DB_HOST', url?.hostname ?? '');
  const database = text('DB_NAME', url ? decodeURIComponent(url.pathname.replace(/^\//, '')) : '');
  const username = text('DB_USER', url ? decodeURIComponent(url.username) : '');
  const password = (
    typeof env.DB_PASSWORD === 'string' ? env.DB_PASSWORD : url ? decodeURIComponent(url.password) : ''
  );
  if (!password)
    throw new Error('Set DB_PASSWORD. Postgres requires a non-empty password.');
  const port =
    typeof env.DB_PORT === 'number'
      ? env.DB_PORT
      : url?.port
        ? Number(url.port)
        : 5432;
  if (!host || !database || !username || !Number.isInteger(port))
    throw new Error('Set DB_HOST, DB_PORT, DB_NAME, DB_USER, and DB_PASSWORD');
  return {
    host,
    port,
    username,
    password,
    database,
    ssl: env.DB_SSL ? { rejectUnauthorized: true } : false,
  };
}

export function typeOrmConnection(env: Record<string, unknown>) {
  const settings = databaseSettings(env);
  return {
    type: 'postgres' as const,
    installExtensions: false,
    host: settings.host,
    port: settings.port,
    username: settings.username,
    password: settings.password,
    database: settings.database,
    ssl: settings.ssl,
  };
}

export function activityDatabaseSettings(env: Record<string, unknown>): DatabaseSettings {
  const main = databaseSettings(env);
  const text = (key: string) => {
    const value = env[key];
    return typeof value === 'string' && value.length > 0 ? value : '';
  };
  const database =
    env.NODE_ENV === 'test' ? main.database : text('LOG_DB_NAME') || 'nexus_activity';
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(database))
    throw new Error('LOG_DB_NAME must be a plain database name');
  const port = typeof env.LOG_DB_PORT === 'number' ? env.LOG_DB_PORT : main.port;
  return {
    host: text('LOG_DB_HOST') || main.host,
    port,
    username: text('LOG_DB_USER') || main.username,
    password: text('LOG_DB_PASSWORD') || main.password,
    database,
    ssl: env.LOG_DB_SSL ? { rejectUnauthorized: true } : main.ssl,
  };
}

const nodeRequire = createRequire(__filename);

type PgClient = {
  connect(): Promise<void>;
  query(sql: string, params?: unknown[]): Promise<{ rowCount: number | null }>;
  end(): Promise<void>;
};

export async function ensureActivityDatabase(settings: DatabaseSettings) {
  if (settings.database === 'postgres') return;
  const { Client } = nodeRequire('pg') as {
    Client: new (config: {
      host: string;
      port: number;
      user: string;
      password: string;
      database: string;
      ssl?: false | { rejectUnauthorized: boolean };
    }) => PgClient;
  };
  const client = new Client({
    host: settings.host,
    port: settings.port,
    user: settings.username,
    password: settings.password,
    database: 'postgres',
    ssl: settings.ssl,
  });
  await client.connect();
  try {
    const existing = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [settings.database]);
    if (existing.rowCount === 0) await client.query(`CREATE DATABASE "${settings.database}"`);
  } finally {
    await client.end();
  }
}
