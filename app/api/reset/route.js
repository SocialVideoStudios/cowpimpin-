import { adminRoute, json, fail, body } from '@/lib/api';
import { query, ensureSchema, setSetting } from '@/lib/db';

export const dynamic = 'force-dynamic';

// Start fresh: erase every record (people, listings, sales, money, pipeline).
// Team logins and settings stay. HerdYard listings come back on the next sync.
const TABLES = ['pipeline', 'referrals', 'referrers', 'loads', 'sends', 'purchases', 'deals', 'spend', 'costs', 'shoots',
  'buyer_notes', 'tasks', 'leads', 'submissions', 'buyers', 'sellers', 'listings', 'market_prices'];

export const POST = adminRoute(async (req) => {
  const b = await body(req);
  if (String(b.confirm || '').trim().toUpperCase() !== 'ERASE') return fail('Type ERASE to confirm.', 400);
  await ensureSchema();
  await query(`TRUNCATE ${TABLES.join(', ')} RESTART IDENTITY CASCADE`);
  await setSetting('demo', { on: false });
  return json({ ok: true });
}, { roles: ['owner'] });
