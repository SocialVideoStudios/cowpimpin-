// Database connection. HerdYard creates a Postgres database (on Neon) for this site and
// passes its address in as private settings. Nothing secret is stored in the code.
//   DATABASE_URL            pooled connection, used for everyday requests
//   DATABASE_URL_UNPOOLED   direct connection, used for one-time table setup and upgrades
import pg from 'pg';

const { Pool, types } = pg;
// Return DATE columns as plain 'YYYY-MM-DD' text so time zones never shift a day.
types.setTypeParser(1082, (v) => v);
import { MIGRATIONS, SCHEMA_VERSION } from './schema';

const g = globalThis;

function makePool(url, max) {
  return new Pool({
    connectionString: url,
    max,
    connectionTimeoutMillis: 4000,
    idleTimeoutMillis: 20000,
    statement_timeout: 10000,
  });
}

function pooledUrl() {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
}
function directUrl() {
  return process.env.DATABASE_URL_UNPOOLED || process.env.POSTGRES_URL_NON_POOLING || process.env.DIRECT_URL || pooledUrl();
}

export function hasDatabase() {
  return Boolean(pooledUrl());
}

export function pool() {
  if (!g.__cpPool) g.__cpPool = makePool(pooledUrl(), 5);
  return g.__cpPool;
}

export async function query(text, params = []) {
  await ensureSchema();
  return pool().query(text, params);
}

// Builds missing tables and applies upgrades on the first request. A version number
// in the settings table keeps each upgrade from running twice, and an advisory lock
// stops two servers from doing it at the same time.
export async function ensureSchema() {
  if (g.__cpSchemaReady) return;
  if (!g.__cpSchemaPromise) {
    g.__cpSchemaPromise = (async () => {
      if (!hasDatabase()) throw new Error('No database is connected (DATABASE_URL is not set).');
      const direct = makePool(directUrl(), 1);
      const client = await direct.connect();
      try {
        await client.query('SELECT pg_advisory_lock(80470001)');
        await client.query(`CREATE TABLE IF NOT EXISTS settings (key text PRIMARY KEY, value jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`);
        const r = await client.query(`SELECT value FROM settings WHERE key = 'schema_version'`);
        let current = r.rows.length ? Number(r.rows[0].value) : 0;
        for (const m of MIGRATIONS) {
          if (m.version <= current) continue;
          await client.query('BEGIN');
          try {
            for (const sql of m.sql) await client.query(sql);
            await client.query(
              `INSERT INTO settings (key, value) VALUES ('schema_version', $1::jsonb)
               ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
              [JSON.stringify(m.version)]
            );
            await client.query('COMMIT');
            current = m.version;
          } catch (e) {
            await client.query('ROLLBACK');
            throw e;
          }
        }
        if (current !== SCHEMA_VERSION) throw new Error('Database upgrade did not finish.');
      } finally {
        await client.query('SELECT pg_advisory_unlock(80470001)').catch(() => {});
        client.release();
        await direct.end().catch(() => {});
      }
      g.__cpSchemaReady = true;
    })().catch((e) => {
      g.__cpSchemaPromise = null; // try again on the next request
      throw e;
    });
  }
  return g.__cpSchemaPromise;
}

export async function getSetting(key, fallback = null) {
  const r = await query('SELECT value FROM settings WHERE key = $1', [key]);
  return r.rows.length ? r.rows[0].value : fallback;
}

export async function setSetting(key, value) {
  await query(
    `INSERT INTO settings (key, value) VALUES ($1, $2::jsonb)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [key, JSON.stringify(value)]
  );
}
