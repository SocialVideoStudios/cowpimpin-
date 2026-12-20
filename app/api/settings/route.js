import { query, setSetting } from '@/lib/db';
import { adminRoute, json, fail, body } from '@/lib/api';

export const dynamic = 'force-dynamic';
const KEYS = ['deal_terms', 'morning_text', 'paperwork_checklist'];

export const GET = adminRoute(async () => {
  const r = await query('SELECT key, value FROM settings WHERE key = ANY($1)', [KEYS]);
  return json({ settings: Object.fromEntries(r.rows.map((x) => [x.key, x.value])) });
});

export const PUT = adminRoute(async (req) => {
  const b = await body(req);
  if (!KEYS.includes(b.key)) return fail('Unknown setting.');
  if (JSON.stringify(b.value ?? null).length > 20000) return fail('That is too long.');
  await setSetting(b.key, b.value ?? null);
  return json({ ok: true });
}, { roles: ['owner', 'admin'] });
