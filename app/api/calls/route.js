import { pool, query, ensureSchema } from '@/lib/db';
import { adminRoute, json, fail, body } from '@/lib/api';

export const dynamic = 'force-dynamic';

// Phone calls from the Sandhills call tracking export (uploaded on the Phone calls page).
const COLS = ['call_id', 'caller', 'caller_name', 'number_called', 'line_name', 'at', 'duration_sec', 'status', 'city', 'state', 'country', 'recording_url', 'campaign'];
const text = (v, max = 200) => { const s = String(v ?? '').trim().slice(0, max); return s || null; };

function cleanCall(r) {
  const id = Number(r?.call_id);
  if (!Number.isSafeInteger(id) || id <= 0) return { error: 'the call id is missing' };
  const at = String(r.at || '');
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(at) || Number.isNaN(Date.parse(`${at}:00Z`))) return { error: 'the call time is missing or not a date' };
  const dur = Number(r.duration_sec);
  if (!Number.isInteger(dur) || dur < 0 || dur > 86400) return { error: 'the call length is not a time' };
  const url = text(r.recording_url, 600);
  return {
    vals: [id, text(r.caller, 40), text(r.caller_name), text(r.number_called, 40), text(r.line_name), at.replace('T', ' '), dur,
      text(r.status, 40), text(r.city), text(r.state, 40), text(r.country), url && /^https:\/\//i.test(url) ? url : null, text(r.campaign)],
  };
}

export const GET = adminRoute(async () => {
  const r = await query(
    `SELECT id, call_id, caller, caller_name, number_called, line_name, to_char(at, 'YYYY-MM-DD"T"HH24:MI') AS at,
            duration_sec, status, city, state, country, recording_url, campaign
       FROM calls ORDER BY at DESC, call_id DESC LIMIT 20000`);
  return json({ rows: r.rows });
});

// Adds a month's export. A call that is already there (same Sandhills call id) is updated, not doubled. All or nothing.
export const POST = adminRoute(async (req) => {
  const b = await body(req);
  const rows = Array.isArray(b.rows) ? b.rows : [];
  if (!rows.length) return fail('No calls to add.');
  if (rows.length > 5000) return fail('That file has more than 5,000 calls. Upload it in smaller pieces.');
  const cleaned = [];
  for (let i = 0; i < rows.length; i++) {
    const c = cleanCall(rows[i]);
    if (c.error) return fail(`Row ${i + 2} of the file: ${c.error}.`);
    cleaned.push(c.vals);
  }
  await ensureSchema();
  const client = await pool().connect();
  try {
    await client.query('BEGIN');
    let added = 0;
    const ph = COLS.map((_, i) => `$${i + 1}`).join(', ');
    const set = COLS.filter((c) => c !== 'call_id').map((c) => `${c} = EXCLUDED.${c}`).join(', ');
    for (const vals of cleaned) {
      const r = await client.query(`INSERT INTO calls (${COLS.join(', ')}) VALUES (${ph}) ON CONFLICT (call_id) DO UPDATE SET ${set} RETURNING (xmax = 0) AS added`, vals);
      if (r.rows[0]?.added) added++;
    }
    await client.query('COMMIT');
    return json({ added, updated: cleaned.length - added }, 201);
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
});
