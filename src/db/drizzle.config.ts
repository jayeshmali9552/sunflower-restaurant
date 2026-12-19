import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const databaseUrl = process.env['DATABASE_URL']?.trim();

function resolveSsl(url?: string): boolean | { rejectUnauthorized: boolean } {
  const envSsl = process.env['DATABASE_SSL']?.trim().toLowerCase();
  if (envSsl === 'true' || envSsl === '1' || envSsl === 'require') return { rejectUnauthorized: false };
  if (envSsl === 'false' || envSsl === '0' || envSsl === 'disable') return false;
  if (!url) return false;
  try {
    const parsed = new URL(url);
    const sslMode = parsed.searchParams.get('sslmode')?.toLowerCase();
    if (sslMode === 'disable') return false;
    if (sslMode === 'require' || sslMode === 'verify-ca' || sslMode === 'verify-full') {
      return { rejectUnauthorized: false };
    }
    const hostname = parsed.hostname.toLowerCase();
    if (!hostname || hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1') return false;
    if (hostname.includes('.') || hostname.endsWith('render.com')) return { rejectUnauthorized: false };
    return false;
  } catch {
    return false;
  }
}

let dbCredentials:
  | { url: string; ssl?: boolean | { rejectUnauthorized: boolean } }
  | { host: string; port?: number; user: string; password: string; database: string; ssl: boolean | { rejectUnauthorized: boolean } };

if (databaseUrl) {
  const ssl = resolveSsl(databaseUrl);
  dbCredentials = {
    url: databaseUrl,
    ...(ssl ? { ssl } : {}),
  };
} else {
  const sqlHost = process.env['SQL_HOST'] || 'localhost';
  const sqlDbName = process.env['SQL_DB_NAME'];
  const user = process.env['SQL_ADMIN_USER'] || process.env['SQL_USER'];
  const password = process.env['SQL_ADMIN_PASSWORD'] || process.env['SQL_PASSWORD'];
  const sqlPort = process.env['SQL_PORT'] ? Number(process.env['SQL_PORT']) : undefined;

  if (!sqlHost) throw new Error('DATABASE_URL or SQL_HOST must be set in environment variables.');
  if (!sqlDbName) throw new Error('DATABASE_URL or SQL_DB_NAME must be set in environment variables.');
  if (!user) throw new Error('DATABASE_URL or SQL_ADMIN_USER/SQL_USER must be set in environment variables.');
  if (!password) throw new Error('DATABASE_URL or SQL_ADMIN_PASSWORD/SQL_PASSWORD must be set in environment variables.');

  dbCredentials = {
    host: sqlHost,
    ...(sqlPort && Number.isFinite(sqlPort) ? { port: sqlPort } : {}),
    user,
    password,
    database: sqlDbName,
    ssl: resolveSsl(),
  };
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials,
  verbose: true,
});
