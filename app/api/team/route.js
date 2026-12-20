import { query } from '@/lib/db';
import { adminRoute, json, fail, body } from '@/lib/api';
import { hashPassword, cleanEmail, passwordProblem, ROLES } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export const GET = adminRoute(async () => {
  const r = await query('SELECT id, email, name, role, created_at, last_login FROM users ORDER BY created_at');
  return json({ rows: r.rows });
});

export const POST = adminRoute(async (req) => {
  const b = await body(req);
  const email = cleanEmail(b.email); const name = String(b.name || '').trim();
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) return fail('Add a name and a real email address.');
  const role = ROLES.includes(b.role) && b.role !== 'owner' ? b.role : 'staff';
  const p = passwordProblem(b.password); if (p) return fail(p);
  const r = await query(
    'INSERT INTO users (email, name, role, pass_hash) VALUES ($1, $2, $3, $4) RETURNING id, email, name, role, created_at',
    [email, name.slice(0, 80), role, hashPassword(b.password)]
  );
  return json({ row: r.rows[0] }, 201);
}, { roles: ['owner'] });
