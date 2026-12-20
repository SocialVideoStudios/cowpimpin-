import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { query, getSetting, setSetting } from './db';

const COOKIE = 'cp_session';
const DAYS = 30;
export const ROLES = ['owner', 'admin', 'staff'];

export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export function checkPassword(password, stored) {
  try {
    const [, saltB64, hashB64] = String(stored).split('$');
    const expected = Buffer.from(hashB64, 'base64');
    const actual = crypto.scryptSync(password, Buffer.from(saltB64, 'base64'), expected.length);
    return crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

// The signing secret is made once and kept in the database, so no extra settings are needed.
async function secret() {
  if (globalThis.__cpSecret) return globalThis.__cpSecret;
  let s = await getSetting('session_secret');
  if (!s) {
    s = crypto.randomBytes(32).toString('base64');
    await query(
      `INSERT INTO settings (key, value) VALUES ('session_secret', $1::jsonb) ON CONFLICT (key) DO NOTHING`,
      [JSON.stringify(s)]
    );
    s = await getSetting('session_secret');
  }
  globalThis.__cpSecret = s;
  return s;
}

function sign(payload, key) {
  return crypto.createHmac('sha256', key).update(payload).digest('base64url');
}

export async function startSession(user) {
  const exp = Date.now() + DAYS * 864e5;
  const payload = Buffer.from(JSON.stringify({ uid: user.id, exp })).toString('base64url');
  const value = `${payload}.${sign(payload, await secret())}`;
  const jar = await cookies();
  jar.set(COOKIE, value, {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: DAYS * 86400,
    secure: process.env.NODE_ENV === 'production',
  });
  await query('UPDATE users SET last_login = now() WHERE id = $1', [user.id]);
}

export async function endSession() {
  const jar = await cookies();
  jar.set(COOKIE, '', { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 0 });
}

export async function currentUser() {
  const jar = await cookies();
  const raw = jar.get(COOKIE)?.value;
  if (!raw || !raw.includes('.')) return null;
  const [payload, sig] = raw.split('.');
  const good = sign(payload, await secret());
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  let data;
  try { data = JSON.parse(Buffer.from(payload, 'base64url').toString()); } catch { return null; }
  if (!data.exp || data.exp < Date.now()) return null;
  const r = await query('SELECT id, email, name, role FROM users WHERE id = $1', [data.uid]);
  return r.rows[0] || null;
}

export async function userCount() {
  const r = await query('SELECT count(*)::int AS n FROM users');
  return r.rows[0].n;
}

export function cleanEmail(v) {
  return String(v || '').trim().toLowerCase();
}

export function passwordProblem(p) {
  if (typeof p !== 'string' || p.length < 10) return 'Use at least 10 characters for the password.';
  if (p.length > 200) return 'That password is too long.';
  return null;
}

export { setSetting };
