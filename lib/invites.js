import crypto from 'crypto';
import { query } from './db';

// Team invites: a one-time link that lets someone set up their own login.
export const INVITE_DAYS = 7;
export const hashToken = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
export const newToken = () => crypto.randomBytes(24).toString('base64url');

// The open invite for a link, or null if it's used, canceled, expired or made up.
export async function findInvite(token) {
  if (!token || String(token).length < 20) return null;
  const r = await query(
    `SELECT i.*, u.name AS invited_by_name FROM invites i LEFT JOIN users u ON u.id = i.invited_by
     WHERE i.token_hash = $1 AND i.used_at IS NULL AND i.canceled_at IS NULL AND i.expires_at > now()`, [hashToken(token)]);
  return r.rows[0] || null;
}
