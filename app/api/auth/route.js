import { query } from '@/lib/db';
import { json, fail, body, dbError } from '@/lib/api';
import {
  currentUser, userCount, startSession, endSession, hashPassword, checkPassword, cleanEmail, passwordProblem,
} from '@/lib/auth';

export const dynamic = 'force-dynamic';

// Small brake on password guessing: 8 tries per email per 15 minutes on this server.
const tries = globalThis.__cpTries || (globalThis.__cpTries = new Map());
function tooMany(key) {
  const now = Date.now();
  const list = (tries.get(key) || []).filter((t) => now - t < 15 * 60e3);
  tries.set(key, list);
  return list.length >= 8;
}
function note(key) { tries.set(key, [...(tries.get(key) || []), Date.now()]); }

export async function GET() {
  try {
    const n = await userCount();
    const user = n ? await currentUser() : null;
    return json({ needsSetup: n === 0, user });
  } catch (e) {
    return dbError(e);
  }
}

export async function POST(req) {
  try {
    const type = req.headers.get('content-type') || '';
    if (!type.includes('application/json')) return fail('Send JSON.', 415);
    const b = await body(req);

    if (b.action === 'logout') { await endSession(); return json({ ok: true }); }

    if (b.action === 'setup') {
      if ((await userCount()) > 0) return fail('The owner account is already set up. Please sign in.', 409);
      const email = cleanEmail(b.email); const name = String(b.name || '').trim();
      if (!name || !/^\S+@\S+\.\S+$/.test(email)) return fail('Add your name and a real email address.');
      const p = passwordProblem(b.password); if (p) return fail(p);
      const r = await query(
        `INSERT INTO users (email, name, role, pass_hash) SELECT $1, $2, 'owner', $3
         WHERE NOT EXISTS (SELECT 1 FROM users) RETURNING id, email, name, role`,
        [email, name.slice(0, 80), hashPassword(b.password)]
      );
      if (!r.rows.length) return fail('The owner account is already set up. Please sign in.', 409);
      await startSession(r.rows[0]);
      return json({ user: r.rows[0] });
    }

    if (b.action === 'login') {
      const email = cleanEmail(b.email);
      if (tooMany(email)) return fail('Too many tries. Wait 15 minutes and try again.', 429);
      const r = await query('SELECT id, email, name, role, pass_hash FROM users WHERE email = $1', [email]);
      const u = r.rows[0];
      if (!u || !checkPassword(String(b.password || ''), u.pass_hash)) {
        note(email);
        return fail("That email and password don't match.", 401);
      }
      tries.delete(email);
      const user = { id: u.id, email: u.email, name: u.name, role: u.role };
      await startSession(user);
      return json({ user });
    }

    if (b.action === 'password') {
      const user = await currentUser();
      if (!user) return fail('Please sign in.', 401);
      const r = await query('SELECT pass_hash FROM users WHERE id = $1', [user.id]);
      if (!checkPassword(String(b.current || ''), r.rows[0].pass_hash)) return fail('Your current password is not right.', 401);
      const p = passwordProblem(b.password); if (p) return fail(p);
      await query('UPDATE users SET pass_hash = $1 WHERE id = $2', [hashPassword(b.password), user.id]);
      return json({ ok: true });
    }

    return fail('Unknown request.');
  } catch (e) {
    return dbError(e);
  }
}
