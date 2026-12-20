import { query } from '@/lib/db';
import { adminRoute, json, fail, body } from '@/lib/api';
import { tableSpec, clean } from '@/lib/tables';
import { touchBuyer, syncDealReferral } from '@/lib/touch';
import { syncPipeline } from '@/lib/pipeline';

export const dynamic = 'force-dynamic';

export const GET = adminRoute(async (req, { params }) => {
  const spec = tableSpec(params.table);
  if (!spec) return fail('Unknown list.', 404);
  const r = await query(`SELECT * FROM ${params.table} ORDER BY ${spec.order} LIMIT 5000`);
  return json({ rows: r.rows });
});

export const POST = adminRoute(async (req, { params }) => {
  const spec = tableSpec(params.table);
  if (!spec) return fail('Unknown list.', 404);
  const { cols, vals, error } = clean(spec, await body(req), { creating: true });
  if (error) return fail(error);
  if (!cols.length) return fail('Nothing to save.');
  const ph = cols.map((c, i) => (spec.cols[c].startsWith('json') ? `$${i + 1}::jsonb` : `$${i + 1}`));
  const r = await query(`INSERT INTO ${params.table} (${cols.join(', ')}) VALUES (${ph.join(', ')}) RETURNING *`, vals);
  await touchBuyer(params.table, r.rows[0]);
  await syncDealReferral(params.table, r.rows[0]).catch(() => {});
  if (['leads', 'listings', 'pipeline'].includes(params.table)) await syncPipeline().catch(() => {});
  return json({ row: r.rows[0] }, 201);
});
