import { query } from '@/lib/db';
import { json } from '@/lib/api';

export const dynamic = 'force-dynamic';

// Collector for the website's own stats (public/track.js). Takes small JSON beacons:
//   { t: 'view', ... }  a page view; returns its id
//   { t: 'end', id, d, s, h }  time on page and how far they scrolled
//   { t: 'ev', id, k, l, x, y, w, h }  a tap, call, text, form or listing view
// Stores no IP address. Bots are skipped.
const BOT = /bot|crawl|spider|slurp|bing|facebookexternalhit|preview|monitor|headless|lighthouse|pingdom|uptime|curl|wget|python|go-http|axios|node-fetch/i;
const cut = (v, n = 200) => (v === undefined || v === null ? null : String(v).slice(0, n));
const num = (v, lo, hi) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null; };
const hits = globalThis.__cpT || (globalThis.__cpT = new Map());

function device(ua, w) {
  if (/iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return 'Tablet';
  if (/Mobi|iPhone|Android/i.test(ua) || (w && w < 700)) return 'Phone';
  return 'Computer';
}
function browser(ua) {
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) return 'Facebook app';
  if (/Instagram/i.test(ua)) return 'Instagram app';
  if (/Edg\//.test(ua)) return 'Edge';
  if (/SamsungBrowser/.test(ua)) return 'Samsung';
  if (/CriOS|Chrome\//.test(ua)) return 'Chrome';
  if (/FxiOS|Firefox\//.test(ua)) return 'Firefox';
  if (/Safari\//.test(ua)) return 'Safari';
  return 'Other';
}
function os(ua) {
  if (/iPhone|iPad|iPod/.test(ua)) return 'iPhone/iPad';
  if (/Android/.test(ua)) return 'Android';
  if (/Windows/.test(ua)) return 'Windows';
  if (/Mac OS X|Macintosh/.test(ua)) return 'Mac';
  if (/CrOS/.test(ua)) return 'Chromebook';
  if (/Linux/.test(ua)) return 'Linux';
  return 'Other';
}
const SOURCES = [
  [/google\./, 'Google'], [/bing\./, 'Bing'], [/yahoo\./, 'Yahoo'], [/duckduckgo/, 'DuckDuckGo'],
  [/facebook\.|fb\.com|fb\.me|m\.me/, 'Facebook'], [/instagram\./, 'Instagram'], [/tiktok\./, 'TikTok'], [/youtube\.|youtu\.be/, 'YouTube'],
  [/twitter\.|x\.com|t\.co$/, 'X'], [/herdyard\./, 'HerdYard'], [/cattlealert|cattle-alert/, 'Cattle Alert'], [/craigslist/, 'Craigslist'],
];
function source(ref, utm) {
  if (utm) return utm.charAt(0).toUpperCase() + utm.slice(1);
  if (!ref) return 'Direct';
  for (const [re, name] of SOURCES) if (re.test(ref)) return name;
  return ref;
}
const head = (req, k) => { const v = req.headers.get(k); try { return v ? decodeURIComponent(v) : null; } catch { return v; } };

export async function POST(req) {
  try {
    const ua = req.headers.get('user-agent') || '';
    if (!ua || BOT.test(ua)) return json({ ok: true });
    const ip = (req.headers.get('x-forwarded-for') || 'x').split(',')[0].trim();
    const now = Date.now(); const h = hits.get(ip) || [];
    const recent = h.filter((t) => now - t < 60000); recent.push(now); hits.set(ip, recent);
    if (recent.length > 120) return json({ ok: true }); // more than 2 a second for a minute: ignore
    if (hits.size > 5000) hits.clear();
    let b = {};
    try { b = JSON.parse(await req.text()); } catch { return json({ ok: true }); }
    const id = num(b.id, 1, 9e15);
    if (b.t === 'view') {
      const path = cut(b.p, 300) || '/';
      if (path.startsWith('/admin') || path.startsWith('/api')) return json({ ok: true });
      let ref = null;
      try { if (b.r) { const u = new URL(b.r); if (u.hostname !== new URL(req.url).hostname && !u.hostname.endsWith('herdyardsite.com')) ref = u.hostname.replace(/^www\./, ''); } } catch {}
      const w = num(b.w, 0, 10000);
      const lat = Number(req.headers.get('x-vercel-ip-latitude')); const lng = Number(req.headers.get('x-vercel-ip-longitude'));
      const r = await query(
        `INSERT INTO visits (vid, sid, path, title, ref, source, medium, campaign, device, browser, os, screen_w, lang, country, region, city, lat, lng, is_new)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) RETURNING id`,
        [cut(b.v, 40), cut(b.s, 40), path, cut(b.ti, 200), ref, source(ref, cut(b.us, 60)), cut(b.um, 60), cut(b.uc, 100),
          device(ua, w), browser(ua), os(ua), w, cut(b.l, 20), head(req, 'x-vercel-ip-country'), head(req, 'x-vercel-ip-country-region'), head(req, 'x-vercel-ip-city'),
          Number.isFinite(lat) && lat ? Math.round(lat * 100) / 100 : null, Number.isFinite(lng) && lng ? Math.round(lng * 100) / 100 : null, Boolean(b.n)]);
      return json({ id: r.rows[0].id });
    }
    if (b.t === 'end' && id) {
      await query('UPDATE visits SET duration_ms = GREATEST(COALESCE(duration_ms,0), $2), scroll_pct = GREATEST(COALESCE(scroll_pct,0), $3), page_h = COALESCE($4, page_h) WHERE id = $1 AND at > now() - interval \'1 day\'',
        [id, num(b.d, 0, 3600000), num(b.sc, 0, 100), num(b.h, 0, 100000)]);
      return json({ ok: true });
    }
    if (b.t === 'ev') {
      const kind = cut(b.k, 30);
      if (!kind) return json({ ok: true });
      const x = Number(b.x);
      await query('INSERT INTO site_events (visit_id, vid, sid, path, kind, label, x, y, page_w, page_h, device) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',
        [id, cut(b.v, 40), cut(b.s, 40), cut(b.p, 300), kind, cut(b.l, 120), Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : null, num(b.y, 0, 100000), num(b.w, 0, 10000), num(b.h, 0, 100000), device(ua, num(b.w, 0, 10000))]);
      return json({ ok: true });
    }
    return json({ ok: true });
  } catch (e) {
    console.error('[t]', e?.message);
    return json({ ok: true });
  }
}
