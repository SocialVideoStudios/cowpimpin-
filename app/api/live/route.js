import { query, setSetting } from '@/lib/db';
import { adminRoute, json, fail, body } from '@/lib/api';
import { liveSettings, youtubeEmbed, viewersNow, cleanComment } from '@/lib/live';

export const dynamic = 'force-dynamic';

// Manager side of Clay Live: settings, moderation, and Clay's own comments.
export const GET = adminRoute(async () => {
  const s = await liveSettings();
  const comments = (await query(`SELECT id, at, name, body, likes, hidden, from_clay FROM live_comments ORDER BY id DESC LIMIT 200`)).rows;
  const since = s.started_at || new Date(Date.now() - 864e5).toISOString();
  const r = (await query(`SELECT kind, count(*) c FROM live_reactions WHERE at >= $1 GROUP BY kind`, [since])).rows;
  const count = Number((await query(`SELECT count(*) c FROM live_comments WHERE at >= $1 AND NOT hidden`, [since])).rows[0].c);
  return json({ settings: s, embed: youtubeEmbed(s.source), viewers: s.on ? await viewersNow() : 0, comments, reactions: Object.fromEntries(r.map((x) => [x.kind, Number(x.c)])), commentCount: count });
});

export const POST = adminRoute(async (req, { user }) => {
  const b = await body(req);
  if (b.t === 'settings') {
    const cur = await liveSettings();
    const source = String(b.source ?? cur.source).trim().slice(0, 300);
    if (source && !youtubeEmbed(source)) return fail('That doesn’t look like a YouTube channel ID or link. A channel ID starts with UC.');
    const on = b.on ?? cur.on;
    const next = { on: Boolean(on), source, title: String(b.title ?? cur.title).slice(0, 120), next: String(b.next ?? cur.next).slice(0, 120), chat: b.chat ?? cur.chat,
      started_at: on && !cur.on ? new Date().toISOString() : on ? cur.started_at : cur.started_at };
    await setSetting('live', next);
    return json({ ok: true, settings: next });
  }
  if (b.t === 'hide' || b.t === 'show') {
    await query(`UPDATE live_comments SET hidden = $2 WHERE id = $1`, [Number(b.id), b.t === 'hide']);
    return json({ ok: true });
  }
  if (b.t === 'clear') {
    await query(`UPDATE live_comments SET hidden = true WHERE NOT hidden`);
    return json({ ok: true });
  }
  if (b.t === 'say') {
    const c = cleanComment(b.body);
    if (c.error) return fail(c.error);
    const r = await query(`INSERT INTO live_comments (vid, name, body, from_clay) VALUES ('clay', $1, $2, true) RETURNING *`, [b.name || 'Clay', c.text]);
    return json({ comment: r.rows[0] });
  }
  return fail('Unknown action.');
}, { roles: ['owner', 'admin', 'staff'] });
