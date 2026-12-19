import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export function resolvePostgresSsl(connectionString?: string): false | { rejectUnauthorized: boolean } {
  const envSsl = process.env['DATABASE_SSL']?.trim().toLowerCase();
  if (envSsl === 'true' || envSsl === '1' || envSsl === 'require') {
    return { rejectUnauthorized: false };
  }
  if (envSsl === 'false' || envSsl === '0' || envSsl === 'disable') {
    return false;
  }
  if (!connectionString) return false;

  try {
    const parsed = new URL(connectionString);
    const sslMode = parsed.searchParams.get('sslmode')?.toLowerCase();
    if (sslMode === 'disable') return false;
    if (sslMode === 'require' || sslMode === 'verify-ca' || sslMode === 'verify-full' || sslMode === 'prefer') {
      return { rejectUnauthorized: false };
    }
    const hostname = parsed.hostname.toLowerCase();
    if (!hostname || hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1') {
      return false;
    }
    // External managed Postgres hosts (Render external, Neon, Supabase, Railway, RDS, etc.) use TLS
    if (hostname.includes('.') || hostname.endsWith('render.com')) {
      return { rejectUnauthorized: false };
    }
    return false;
  } catch {
    return false;
  }
}

export function getDatabaseConnectionMode(): 'DATABASE_URL' | 'SQL_HOST' {
  return process.env['DATABASE_URL']?.trim() ? 'DATABASE_URL' : 'SQL_HOST';
}

export function buildPoolConfig(): PoolConfig {
  const databaseUrl = process.env['DATABASE_URL']?.trim();
  const baseOptions: PoolConfig = {
    max: Number(process.env['PG_POOL_MAX']) || 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 15000,
    keepAlive: true,
  };

  if (databaseUrl) {
    const ssl = resolvePostgresSsl(databaseUrl);
    return {
      ...baseOptions,
      connectionString: databaseUrl,
      ...(ssl ? { ssl } : {}),
    };
  }

  const sqlPort = process.env['SQL_PORT'] ? Number(process.env['SQL_PORT']) : undefined;
  const ssl = resolvePostgresSsl();
  return {
    ...baseOptions,
    host: process.env['SQL_HOST'] || 'localhost',
    ...(sqlPort && Number.isFinite(sqlPort) ? { port: sqlPort } : {}),
    user: process.env['SQL_USER'],
    password: process.env['SQL_PASSWORD'],
    database: process.env['SQL_DB_NAME'],
    ...(ssl ? { ssl } : {}),
  };
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(buildPoolConfig());

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

export const pool = createPool();
export const db = drizzle(pool, { schema });
