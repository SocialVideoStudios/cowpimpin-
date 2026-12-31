import { query } from '@/lib/db';
import { json, fail } from '@/lib/api';
import { hashPassword, passwordProblem, startSession } from '@/lib/auth';
import { findInvite } from '@/lib/invites';

export const dynamic = 'force-dynamic';

const tries = globalThis.__cpInv || (globalThis.__cpInv = new Map());
function tooMany(ip) {
  const now = Date.now(); const t = (tries.get(ip) || []).filter((x) => now - x < 15 * 60000);
  t.push(now); tries.set(ip, t); if (tries.size > 5000) tries.clear();
  return t.length > 30;
}

// Look up an invite link (public: the person isn't signed in yet).
export async function GET(req) {
  const ip = (req.headers.get('x-forwarded-for') || 'x').split(',')[0].trim();
  if (tooMany(ip)) return fail('Too many tries. Wait a few minutes.', 429);
  const inv = await findInvite(new URL(req.url).searchParams.get('code'));
  if (!inv) return fail('This invite link has expired or was already used. Ask for a new one.', 404);
  return json({ invite: { email: inv.email, name: inv.name, role: inv.role, invited_by: inv.invited_by_name } });
}

// Accept: set a name and password, create the login, and sign them in.
export async function POST(req) {
  let b = {};
  try { b = await req.json(); } catch { return fail('Bad request.'); }
  const inv = await findInvite(b.code);
  if (!inv) return fail('This invite link has expired or was already used. Ask for a new one.', 404);
  const name = String(b.name || '').trim().slice(0, 80);
  if (!name) return fail('Add your name.');
  const p = passwordProblem(b.password); if (p) return fail(p);
  const taken = await query('SELECT 1 FROM users WHERE email = $1', [inv.email]);
  if (taken.rows.length) return fail('You already have a login. Sign in with your email instead.', 409);
  const r = await query('INSERT INTO users (email, name, role, pass_hash) VALUES ($1,$2,$3,$4) RETURNING id, email, name, role',
    [inv.email, name, inv.role, hashPassword(b.password)]);
  const user = r.rows[0];
  await query('UPDATE invites SET used_at = now(), used_by = $2 WHERE id = $1', [inv.id, user.id]);
  await startSession(user);
  return json({ user });
}
