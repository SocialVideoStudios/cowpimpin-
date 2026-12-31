import { query } from '@/lib/db';
import { json, fail } from '@/lib/api';
import { liveSettings, youtubeEmbed, cleanComment, viewersNow, REACTIONS } from '@/lib/live';

export const dynamic = 'force-dynamic';

const cut = (v, n) => String(v ?? '').trim().slice(0, n);
const hits = globalThis.__cpLive || (globalThis.__cpLive = new Map());
function tooFast(key, gapMs, perMin) {
  const now = Date.now(); const h = (hits.get(key) || []).filter((t) => now - t < 60000);
  if (h.length && now - h[h.length - 1] < gapMs) return true;
  if (h.length >= perMin) return true;
  h.push(now); hits.set(key, h); if (hits.size > 5000) hits.clear();
  return false;
}
const ipOf = (req) => (req.headers.get('x-forwarded-for') || 'x').split(',')[0].trim();

// GET ?after=<last comment id>&r=<last reaction id>&vid=<visitor>
export async function GET(req) {
  const u = new URL(req.url);
  const after = Math.max(0, Number(u.searchParams.get('after')) || 0);
  const rAfter = Math.max(0, Number(u.searchParams.get('r')) || 0);
  const vid = cut(u.searchParams.get('vid'), 40);
  const s = await liveSettings();
  if (vid && s.on) await query(`INSERT INTO live_viewers (vid, seen) VALUES ($1, now()) ON CONFLICT (vid) DO UPDATE SET seen = now()`, [vid]);
  const comments = after
    ? (await query(`SELECT id, at, name, body, likes, from_clay FROM live_comments WHERE id > $1 AND NOT hidden ORDER BY id LIMIT 100`, [after])).rows
    : (await query(`SELECT * FROM (SELECT id, at, name, body, likes, from_clay FROM live_comments WHERE NOT hidden ORDER BY id DESC LIMIT 60) x ORDER BY id`)).rows;
  // Likes change on older comments too: send current counts for the recent ones.
  const likes = (await query(`SELECT id, likes FROM live_comments WHERE NOT hidden AND likes > 0 AND at > now() - interval '1 day' ORDER BY id DESC LIMIT 150`)).rows;
  const hidden = (await query(`SELECT id FROM live_comments WHERE hidden AND at > now() - interval '1 day' ORDER BY id DESC LIMIT 100`)).rows.map((r) => Number(r.id));
  const lastR = Number((await query(`SELECT COALESCE(max(id),0) m FROM live_reactions`)).rows[0].m);
  const reactions = rAfter ? (await query(`SELECT kind FROM live_reactions WHERE id > $1 ORDER BY id LIMIT 60`, [rAfter])).rows.map((r) => r.kind) : [];
  const totals = s.started_at
    ? Object.fromEntries((await query(`SELECT kind, count(*) c FROM live_reactions WHERE at >= $1 GROUP BY kind`, [s.started_at])).rows.map((r) => [r.kind, Number(r.c)]))
    : {};
  return json({
    live: { on: s.on, embed: youtubeEmbed(s.source), title: s.title, next: s.next, chat: s.on && s.chat },
    viewers: s.on ? await viewersNow() : 0,
    comments, likes, hidden, reactions, lastR, totals,
  });
}

// POST { t:'comment', name, body, vid } | { t:'react', kind, vid } | { t:'like', id, vid }
export async function POST(req) {
  let b = {};
  try { b = JSON.parse(await req.text()); } catch { return fail('Bad request.'); }
  if (b.hp) return json({ ok: true });
  const ip = ipOf(req);
  const s = await liveSettings();
  if (b.t === 'comment') {
    if (!s.on || !s.chat) return fail('The chat opens when Clay goes live.');
    const name = cut(b.name, 40).replace(/https?:\/\/\S+/g, '');
    if (!name) return fail('Add your name first.');
    const c = cleanComment(b.body);
    if (c.error) return fail(c.error);
    if (tooFast(`c:${ip}`, 3000, 12)) return fail('Slow down a little — one comment every few seconds.', 429);
    const r = await query(`INSERT INTO live_comments (vid, name, body) VALUES ($1,$2,$3) RETURNING id, at, name, body, likes, from_clay`, [cut(b.vid, 40), name, c.text]);
    return json({ comment: r.rows[0] });
  }
  if (b.t === 'react') {
    if (!REACTIONS.includes(b.kind)) return fail('Unknown reaction.');
    if (tooFast(`r:${ip}`, 150, 120)) return json({ ok: true });
    await query(`INSERT INTO live_reactions (vid, kind) VALUES ($1,$2)`, [cut(b.vid, 40), b.kind]);
    return json({ ok: true });
  }
  if (b.t === 'like') {
    const id = Number(b.id);
    if (!id || tooFast(`l:${ip}:${id}`, 2000, 3)) return json({ ok: true });
    await query(`UPDATE live_comments SET likes = GREATEST(0, likes + $2) WHERE id = $1`, [id, b.undo ? -1 : 1]);
    return json({ ok: true });
  }
  return fail('Bad request.');
}
