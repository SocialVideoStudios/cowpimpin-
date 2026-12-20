import { query } from '@/lib/db';
import { adminRoute, json, fail, body } from '@/lib/api';
import { hashPassword, passwordProblem } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export const PATCH = adminRoute(async (req, { user, params }) => {
  const id = parseInt(params.id, 10);
  const b = await body(req);
  const target = (await query('SELECT id, role FROM users WHERE id = $1', [id])).rows[0];
  if (!target) return fail('That person is not on the team.', 404);
  if (b.role !== undefined) {
    if (target.role === 'owner' || !['admin', 'staff'].includes(b.role)) return fail("The owner's role can't be changed here.");
    await query('UPDATE users SET role = $1 WHERE id = $2', [b.role, id]);
  }
  if (b.password !== undefined) {
    const p = passwordProblem(b.password); if (p) return fail(p);
    await query('UPDATE users SET pass_hash = $1 WHERE id = $2', [hashPassword(b.password), id]);
  }
  return json({ ok: true, by: user.id });
}, { roles: ['owner'] });

export const DELETE = adminRoute(async (req, { user, params }) => {
  const id = parseInt(params.id, 10);
  if (id === user.id) return fail("You can't remove yourself.");
  const r = await query("DELETE FROM users WHERE id = $1 AND role <> 'owner' RETURNING id", [id]);
  if (!r.rows.length) return fail("That person can't be removed.", 400);
  return json({ ok: true });
}, { roles: ['owner'] });
