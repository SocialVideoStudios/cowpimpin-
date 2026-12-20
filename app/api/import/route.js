import { pool, ensureSchema } from '@/lib/db';
import { adminRoute, json, fail, body } from '@/lib/api';
import { tableSpec, clean } from '@/lib/tables';

export const dynamic = 'force-dynamic';

// Creates many listings at once (sale catalog import). All or nothing.
export const POST = adminRoute(async (req) => {
  const b = await body(req);
  const rows = Array.isArray(b.rows) ? b.rows.slice(0, 1000) : [];
  if (!rows.length) return fail('No rows to import.');
  const spec = tableSpec('listings');
  await ensureSchema();
  const client = await pool().connect();
  try {
    await client.query('BEGIN');
    let n = 0;
    for (const row of rows) {
      const { cols, vals, error } = clean(spec, row, { creating: true });
      if (error) { await client.query('ROLLBACK'); return fail(`Row ${n + 1}: ${error}`); }
      const ph = cols.map((_, i) => `$${i + 1}`);
      await client.query(`INSERT INTO listings (${cols.join(', ')}) VALUES (${ph.join(', ')})`, vals);
      n++;
    }
    await client.query('COMMIT');
    return json({ created: n }, 201);
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
});
