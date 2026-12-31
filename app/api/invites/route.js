import { query } from '@/lib/db';
import { adminRoute, json, fail, body } from '@/lib/api';
import { cleanEmail } from '@/lib/auth';
import { INVITE_DAYS, hashToken, newToken } from '@/lib/invites';

export const dynamic = 'force-dynamic';

// Owners and admins can invite people. Admins can invite admins and staff; nobody can invite an owner.
export const GET = adminRoute(async () => {
  const r = await query(
    `SELECT i.id, i.email, i.name, i.role, i.created_at, i.expires_at, u.name AS invited_by_name
     FROM invites i LEFT JOIN users u ON u.id = i.invited_by
     WHERE i.used_at IS NULL AND i.canceled_at IS NULL AND i.expires_at > now() ORDER BY i.created_at DESC`);
  return json({ rows: r.rows });
}, { roles: ['owner', 'admin'] });

export const POST = adminRoute(async (req, { user }) => {
  const b = await body(req);
  if (b.t === 'cancel') {
    await query('UPDATE invites SET canceled_at = now() WHERE id = $1 AND used_at IS NULL', [Number(b.id)]);
    return json({ ok: true });
  }
  const email = cleanEmail(b.email);
  if (!/^\S+@\S+\.\S+$/.test(email)) return fail('Add their email address.');
  const role = ['admin', 'staff'].includes(b.role) ? b.role : 'admin';
  const taken = await query('SELECT 1 FROM users WHERE email = $1', [email]);
  if (taken.rows.length) return fail('That person already has a login. They can sign in with that email.');
  // A new invite to the same email replaces the old one.
  await query('UPDATE invites SET canceled_at = now() WHERE email = $1 AND used_at IS NULL AND canceled_at IS NULL', [email]);
  const token = newToken();
  const r = await query(
    `INSERT INTO invites (token_hash, email, name, role, invited_by, expires_at) VALUES ($1,$2,$3,$4,$5, now() + interval '${INVITE_DAYS} days')
     RETURNING id, email, name, role, created_at, expires_at`,
    [hashToken(token), email, String(b.name || '').trim().slice(0, 80) || null, role, user.id]);
  return json({ row: r.rows[0], path: `/admin/join?code=${token}` }, 201);
}, { roles: ['owner', 'admin'] });
