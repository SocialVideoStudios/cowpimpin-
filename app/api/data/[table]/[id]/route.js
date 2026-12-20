import { query } from '@/lib/db';
import { adminRoute, json, fail, body } from '@/lib/api';
import { tableSpec, clean } from '@/lib/tables';
import { touchBuyer, syncDealReferral } from '@/lib/touch';
import { syncPipeline } from '@/lib/pipeline';

export const dynamic = 'force-dynamic';

export const PATCH = adminRoute(async (req, { params }) => {
  const spec = tableSpec(params.table);
  const id = parseInt(params.id, 10);
  if (!spec || !id) return fail('Unknown record.', 404);
  const { cols, vals, error } = clean(spec, await body(req), { creating: false });
  if (error) return fail(error);
  if (!cols.length) return fail('Nothing to change.');
  const sets = cols.map((c, i) => `${c} = $${i + 1}${spec.cols[c].startsWith('json') ? '::jsonb' : ''}`);
  const r = await query(
    `UPDATE ${params.table} SET ${sets.join(', ')}, updated_at = now() WHERE id = $${cols.length + 1} RETURNING *`,
    [...vals, id]
  );
  if (!r.rows.length) return fail('That record no longer exists.', 404);
  await touchBuyer(params.table, r.rows[0]);
  await syncDealReferral(params.table, r.rows[0]).catch(() => {});
  if (['leads', 'listings', 'pipeline'].includes(params.table)) await syncPipeline().catch(() => {});
  return json({ row: r.rows[0] });
});

export const DELETE = adminRoute(async (req, { params }) => {
  const spec = tableSpec(params.table);
  const id = parseInt(params.id, 10);
  if (!spec || !id) return fail('Unknown record.', 404);
  await query(`DELETE FROM ${params.table} WHERE id = $1`, [id]);
  return json({ ok: true });
});
