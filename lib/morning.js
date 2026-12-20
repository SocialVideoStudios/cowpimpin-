// Sends Clay's morning text through Twilio.
// The Twilio details are saved by the owner in Settings and stay on the server:
// no page or API ever sends the auth token back out.
import crypto from 'node:crypto';
import { query, getSetting, setSetting } from './db';
import { morningMessage } from './morning-message';

const TZ = 'America/Chicago'; // El Campo, TX
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function texasNow(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' }).formatToParts(d).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute), weekday: p.weekday };
}
function minutesOf(t) {
  const m = /^(\d{1,2}):(\d{2})\s*([AP]M)$/i.exec(String(t || '6:00 AM').trim());
  if (!m) return 360;
  return ((Number(m[1]) % 12) + (m[3].toUpperCase() === 'PM' ? 12 : 0)) * 60 + Number(m[2]);
}
const e164 = (p) => {
  const d = String(p || '').replace(/[^\d+]/g, '');
  if (d.startsWith('+')) return d;
  if (d.length === 10) return `+1${d}`;
  if (d.length === 11 && d.startsWith('1')) return `+${d}`;
  return null;
};

export async function twilioStatus() {
  const t = (await getSetting('twilio')) || {};
  return { connected: Boolean(t.sid && t.token && t.from), from: t.from || '', account: t.sid ? `…${t.sid.slice(-4)}` : '' };
}

export async function saveTwilio({ sid, token, from }) {
  sid = String(sid || '').trim(); token = String(token || '').trim();
  const num = e164(from);
  if (!/^AC[0-9a-f]{32}$/i.test(sid)) throw new Error('The Account SID starts with AC and is 34 characters. Copy it from the Twilio Console.');
  if (!/^[0-9a-f]{32}$/i.test(token)) throw new Error('The Auth Token is 32 letters and numbers. Copy it from the Twilio Console.');
  if (!num) throw new Error('Add the Twilio phone number, like (979) 555-0123.');
  await setSetting('twilio', { sid, token, from: num });
}

export async function clearTwilio() { await setSetting('twilio', null); }

async function fetchTwilio(url, opts) {
  try { return await fetch(url, opts); } catch { throw new Error('Couldn’t reach Twilio. Try again in a minute.'); }
}

export async function sendSms(to, body) {
  const t = (await getSetting('twilio')) || {};
  if (!t.sid || !t.token || !t.from) throw new Error('Twilio isn’t connected yet.');
  const num = e164(to);
  if (!num) throw new Error('The "Send to" number doesn’t look like a US phone number.');
  const res = await fetchTwilio(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(t.sid)}/Messages.json`, {
    method: 'POST',
    headers: { Authorization: `Basic ${Buffer.from(`${t.sid}:${t.token}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ To: num, From: t.from, Body: body }),
    signal: AbortSignal.timeout(15000),
  });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(`Twilio said: ${d.message || `HTTP ${res.status}`}`); e.code = d.code; throw e; }
  return d.sid;
}

async function todaysData() {
  const tables = ['tasks', 'leads', 'deals', 'purchases', 'loads', 'submissions', 'market_prices'];
  const out = {};
  // Example data (Settings → example data) never goes into the real morning text.
  const real = {
    tasks: ` WHERE NOT is_demo AND (buyer_id IS NULL OR buyer_id NOT IN (SELECT id FROM buyers WHERE is_demo)) AND (seller_id IS NULL OR seller_id NOT IN (SELECT id FROM sellers WHERE is_demo))`,
    leads: ' WHERE NOT is_demo', deals: ' WHERE NOT is_demo', purchases: ' WHERE NOT is_demo', loads: ' WHERE NOT is_demo',
  };
  for (const t of tables) out[t] = (await query(`SELECT * FROM ${t}${real[t] || ''}${t === 'market_prices' ? ' ORDER BY report_date DESC NULLS LAST' : ''}`)).rows;
  return out;
}

export async function buildMorning() {
  const cfg = (await getSetting('morning_text')) || {};
  const now = texasNow();
  return { cfg, now, body: morningMessage(await todaysData(), cfg, now.day) };
}

// "Send a test now" from Settings.
export async function sendMorningNow() {
  const { cfg, now, body } = await buildMorning();
  const sid = await sendSms(cfg.phone, body);
  await setSetting('morning_last', { day: now.day, at: new Date().toISOString(), ok: true, test: true });
  return sid;
}

// Called on a schedule. Sends once a day, at or after the chosen time, on the chosen days.
export async function runMorning() {
  const { cfg, now, body } = await buildMorning();
  if (!cfg.on) return { sent: false, why: 'Morning text is off.' };
  const weekday = now.weekday || DAY_NAMES[new Date().getDay()];
  if (!(cfg.days || []).includes(weekday)) return { sent: false, why: `Not set to send on ${weekday}.` };
  const due = minutesOf(cfg.time);
  if (now.minutes < due) return { sent: false, why: 'Not time yet.' };
  if (now.minutes > due + 180) return { sent: false, why: 'Too late in the day to send this morning’s text.' };
  const last = (await getSetting('morning_last')) || {};
  if (last.day === now.day && last.ok && !last.test) return { sent: false, why: 'Already sent today.' };
  try {
    await sendSms(cfg.phone, body);
    await setSetting('morning_last', { day: now.day, at: new Date().toISOString(), ok: true });
    return { sent: true };
  } catch (e) {
    await setSetting('morning_last', { day: now.day, at: new Date().toISOString(), ok: false, error: e.message });
    throw e;
  }
}

// The schedule key lets GitHub's timer ask the site to send. Only its hash is stored.
const hash = (k) => crypto.createHash('sha256').update(String(k)).digest('hex');
export async function newScheduleKey() {
  const key = `cpm_${crypto.randomBytes(24).toString('base64url')}`;
  await setSetting('morning_key', { hash: hash(key), made: new Date().toISOString() });
  return key;
}
export async function scheduleKeyOk(key) {
  const k = (await getSetting('morning_key')) || {};
  if (!k.hash || !key) return false;
  const a = Buffer.from(k.hash, 'hex'); const b = Buffer.from(hash(key), 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
export async function scheduleKeyMade() { return ((await getSetting('morning_key')) || {}).made || null; }
