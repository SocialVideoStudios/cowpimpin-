import { NextResponse } from 'next/server';
import { currentUser } from './auth';

export function json(data, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

export function fail(message, status = 400) {
  return json({ error: message }, status);
}

// Wraps an admin API handler: checks the database, the login, and (for changes) that the
// request came from this site as JSON, which blocks cross-site form posts.
export function adminRoute(handler, { roles = null } = {}) {
  return async (req, ctx) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        const type = req.headers.get('content-type') || '';
        if (!type.includes('application/json')) return fail('Send JSON.', 415);
      }
      const user = await currentUser();
      if (!user) return fail('Please sign in.', 401);
      if (roles && !roles.includes(user.role)) return fail(roles.length === 1 ? 'Only the owner can do that.' : "You don't have permission to do that.", 403);
      const params = ctx?.params ? await ctx.params : {};
      return await handler(req, { user, params });
    } catch (e) {
      return dbError(e);
    }
  };
}

export function dbError(e) {
  const msg = String(e?.message || e);
  const down = /DATABASE_URL|ECONNREFUSED|ENOTFOUND|timeout|terminat|connect/i.test(msg);
  console.error('[api]', msg);
  if (down) return fail("The database isn't available right now. Try again in a minute.", 503);
  if (e?.code === '23505') return fail('That already exists.', 409);
  if (e?.code === '23503') return fail('That record is linked to something that no longer exists.', 409);
  if (e?.code === '22P02' || e?.code === '22007' || e?.code === '22008') return fail('One of the values is in the wrong format.', 400);
  return fail('Something went wrong saving that.', 500);
}

export async function body(req) {
  try { return await req.json(); } catch { return {}; }
}
