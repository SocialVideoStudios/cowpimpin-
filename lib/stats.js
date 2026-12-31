import { query } from './db';

// Website stats, worked out in the database. Times are Texas time.
const TZ = 'America/Chicago';
export const RANGES = { today: 0, '7d': 7, '30d': 30, '90d': 90, '365d': 365 };

function window(range) {
  const days = RANGES[range] ?? 30;
  // today = since midnight Texas time; otherwise the last N days.
  const start = days === 0 ? `(date_trunc('day', now() AT TIME ZONE '${TZ}') AT TIME ZONE '${TZ}')` : `now() - interval '${days} days'`;
  const prevStart = days === 0 ? `(${start} - interval '1 day')` : `now() - interval '${days * 2} days'`;
  return { start, prevStart, prevEnd: start, days };
}
const rows = async (sql, p = []) => (await query(sql, p)).rows;
const n = (v) => Number(v) || 0;

async function totals(from, to) {
  const t = (await rows(`
    WITH v AS (SELECT * FROM visits WHERE at >= ${from} AND at < ${to}),
    s AS (SELECT sid, count(*) views, sum(COALESCE(duration_ms,0)) ms FROM v GROUP BY sid),
    e AS (SELECT * FROM site_events WHERE at >= ${from} AND at < ${to})
    SELECT (SELECT count(DISTINCT vid) FROM v) visitors,
           (SELECT count(DISTINCT vid) FROM v WHERE is_new) new_visitors,
           (SELECT count(*) FROM s) sessions,
           (SELECT count(*) FROM v) views,
           (SELECT COALESCE(avg(ms),0) FROM s) avg_ms,
           (SELECT count(*) FROM s WHERE views = 1) bounces,
           (SELECT count(*) FROM e WHERE kind = 'lead') leads,
           (SELECT count(*) FROM e WHERE kind = 'call') calls,
           (SELECT count(*) FROM e WHERE kind = 'text') texts,
           (SELECT count(DISTINCT sid) FROM e WHERE kind IN ('lead','call','text')) converted,
           (SELECT count(*) FROM e WHERE kind = 'listing') listing_clicks`))[0];
  return Object.fromEntries(Object.entries(t).map(([k, v]) => [k, n(v)]));
}

export async function siteStats(range) {
  const { start, prevStart, prevEnd, days } = window(range);
  const W = `at >= ${start}`;
  const [now, prev] = await Promise.all([totals(start, 'now()'), totals(prevStart, prevEnd)]);
  const byDay = days === 0
    ? await rows(`SELECT to_char(date_trunc('hour', at AT TIME ZONE '${TZ}'), 'HH24') d, count(DISTINCT vid) visitors, count(*) views FROM visits WHERE ${W} GROUP BY 1 ORDER BY 1`)
    : await rows(`SELECT to_char(date_trunc('day', at AT TIME ZONE '${TZ}'), 'YYYY-MM-DD') d, count(DISTINCT vid) visitors, count(*) views FROM visits WHERE ${W} GROUP BY 1 ORDER BY 1`);
  const q = (sql) => rows(sql);
  const [grid, pages, entries, exits, sources, refs, campaigns, devices, browsers, oses, screens, langs,
    countries, regions, cities, taps, listings, sections, funnel, live, homeViews] = await Promise.all([
    q(`SELECT extract(isodow FROM at AT TIME ZONE '${TZ}')::int dow, extract(hour FROM at AT TIME ZONE '${TZ}')::int hr, count(*) c FROM visits WHERE ${W} GROUP BY 1,2`),
    q(`SELECT path, max(title) title, count(*) views, count(DISTINCT vid) visitors, avg(duration_ms) avg_ms, avg(scroll_pct) scroll FROM visits WHERE ${W} GROUP BY path ORDER BY views DESC LIMIT 25`),
    q(`SELECT path, count(*) c FROM (SELECT DISTINCT ON (sid) sid, path FROM visits WHERE ${W} ORDER BY sid, at) x GROUP BY path ORDER BY c DESC LIMIT 10`),
    q(`SELECT path, count(*) c FROM (SELECT DISTINCT ON (sid) sid, path FROM visits WHERE ${W} ORDER BY sid, at DESC) x GROUP BY path ORDER BY c DESC LIMIT 10`),
    q(`SELECT COALESCE(source,'Direct') k, count(DISTINCT sid) c, count(DISTINCT vid) v FROM visits WHERE ${W} GROUP BY 1 ORDER BY c DESC LIMIT 15`),
    q(`SELECT ref k, count(DISTINCT sid) c FROM visits WHERE ${W} AND ref IS NOT NULL GROUP BY 1 ORDER BY c DESC LIMIT 15`),
    q(`SELECT campaign k, max(source) s, count(DISTINCT sid) c FROM visits WHERE ${W} AND campaign IS NOT NULL GROUP BY 1 ORDER BY c DESC LIMIT 15`),
    q(`SELECT COALESCE(device,'Other') k, count(DISTINCT vid) c FROM visits WHERE ${W} GROUP BY 1 ORDER BY c DESC`),
    q(`SELECT COALESCE(browser,'Other') k, count(DISTINCT vid) c FROM visits WHERE ${W} GROUP BY 1 ORDER BY c DESC LIMIT 8`),
    q(`SELECT COALESCE(os,'Other') k, count(DISTINCT vid) c FROM visits WHERE ${W} GROUP BY 1 ORDER BY c DESC LIMIT 8`),
    q(`SELECT CASE WHEN screen_w < 480 THEN 'Small phone' WHEN screen_w < 768 THEN 'Phone' WHEN screen_w < 1100 THEN 'Tablet' WHEN screen_w < 1600 THEN 'Laptop' ELSE 'Big screen' END k, count(DISTINCT vid) c FROM visits WHERE ${W} AND screen_w > 0 GROUP BY 1 ORDER BY c DESC`),
    q(`SELECT split_part(lang,'-',1) k, count(DISTINCT vid) c FROM visits WHERE ${W} AND lang IS NOT NULL GROUP BY 1 ORDER BY c DESC LIMIT 8`),
    q(`SELECT COALESCE(country,'Unknown') k, count(DISTINCT vid) c FROM visits WHERE ${W} GROUP BY 1 ORDER BY c DESC LIMIT 20`),
    q(`SELECT region k, count(DISTINCT vid) c FROM visits WHERE ${W} AND country = 'US' AND region IS NOT NULL GROUP BY 1 ORDER BY c DESC`),
    q(`SELECT city k, max(region) region, max(country) country, avg(lat) lat, avg(lng) lng, count(DISTINCT vid) c FROM visits WHERE ${W} AND city IS NOT NULL GROUP BY city, region, country ORDER BY c DESC LIMIT 200`),
    q(`SELECT kind, label, count(*) c FROM site_events WHERE ${W} AND kind IN ('call','text','email','social','herdyard','outbound','link','button') GROUP BY 1,2 ORDER BY c DESC LIMIT 20`),
    q(`SELECT label k, count(*) c, count(DISTINCT vid) v FROM site_events WHERE ${W} AND kind = 'listing' AND label IS NOT NULL GROUP BY 1 ORDER BY c DESC LIMIT 15`),
    q(`SELECT label k, count(DISTINCT visit_id) c FROM site_events WHERE ${W} AND kind = 'section' AND path = '/' GROUP BY 1`),
    q(`SELECT
         (SELECT count(DISTINCT sid) FROM visits WHERE ${W}) visited,
         (SELECT count(DISTINCT sid) FROM (SELECT sid FROM visits WHERE ${W} AND path LIKE '/cattle%' UNION SELECT sid FROM site_events WHERE ${W} AND kind = 'listing') x) cattle,
         (SELECT count(DISTINCT sid) FROM site_events WHERE ${W} AND kind IN ('call','text','form_start')) reached,
         (SELECT count(DISTINCT sid) FROM site_events WHERE ${W} AND kind IN ('call','text','lead')) converted`),
    q(`SELECT DISTINCT ON (sid) sid, path, city, region, device, source, at FROM visits WHERE at > now() - interval '5 minutes' ORDER BY sid, at DESC`),
    q(`SELECT count(*) c FROM visits WHERE ${W} AND path = '/'`),
  ]);
  const forms = await rows(`SELECT label k, sum((kind='form_start')::int) started, sum((kind='form_sent')::int) sent FROM site_events WHERE ${W} AND kind IN ('form_start','form_sent') GROUP BY 1 ORDER BY started DESC LIMIT 10`);
  const leadKinds = await rows(`SELECT label k, count(*) c FROM site_events WHERE ${W} AND kind = 'lead' GROUP BY 1 ORDER BY c DESC`);
  const num = (list, ...keys) => list.map((r) => { const o = { ...r }; for (const k of keys) o[k] = n(r[k]); return o; });
  return {
    range, days, now, prev,
    byDay: num(byDay, 'visitors', 'views'),
    grid: num(grid, 'c'),
    pages: num(pages, 'views', 'visitors', 'avg_ms', 'scroll'),
    entries: num(entries, 'c'), exits: num(exits, 'c'),
    sources: num(sources, 'c', 'v'), refs: num(refs, 'c'), campaigns: num(campaigns, 'c'),
    devices: num(devices, 'c'), browsers: num(browsers, 'c'), oses: num(oses, 'c'), screens: num(screens, 'c'), langs: num(langs, 'c'),
    countries: num(countries, 'c'), regions: num(regions, 'c'), cities: num(cities, 'c', 'lat', 'lng'),
    taps: num(taps, 'c'), listings: num(listings, 'c', 'v'), sections: num(sections, 'c'), homeViews: n(homeViews[0]?.c),
    funnel: Object.fromEntries(Object.entries(funnel[0] || {}).map(([k, v]) => [k, n(v)])),
    forms: num(forms, 'started', 'sent'), leadKinds: num(leadKinds, 'c'),
    live: live.map((r) => ({ path: r.path, city: r.city, region: r.region, device: r.device, source: r.source, at: r.at })),
  };
}

// Tap positions for the click heat map: x is a share of the page width, y is pixels from the top.
export async function heatPoints(range, path, device) {
  const { start } = window(range);
  const dev = device === 'Phone' ? `device = 'Phone'` : `device <> 'Phone'`;
  const pts = await rows(`SELECT round(x::numeric, 3)::float x, (y / 8) * 8 y, count(*)::int c FROM site_events
    WHERE at >= ${start} AND path = $1 AND ${dev} AND x IS NOT NULL AND y IS NOT NULL AND kind NOT IN ('section','form_start','form_submit','form_sent','lead')
    GROUP BY 1, 2 LIMIT 20000`, [path]);
  const scroll = await rows(`SELECT sum((scroll_pct >= 25)::int) s25, sum((scroll_pct >= 50)::int) s50, sum((scroll_pct >= 75)::int) s75, sum((scroll_pct >= 95)::int) s100, count(*) total
    FROM visits WHERE at >= ${start} AND path = $1 AND ${dev.replace('device', 'device')}`, [path]);
  const top = await rows(`SELECT label, kind, count(*)::int c FROM site_events WHERE at >= ${start} AND path = $1 AND ${dev} AND label IS NOT NULL AND kind NOT IN ('section','form_start','form_submit','form_sent','lead') GROUP BY 1,2 ORDER BY c DESC LIMIT 12`, [path]);
  const s = scroll[0] || {};
  return { points: pts, taps: pts.reduce((a, p) => a + p.c, 0), top, scroll: { total: n(s.total), s25: n(s.s25), s50: n(s.s50), s75: n(s.s75), s100: n(s.s100) } };
}

// Keeps the stats tables from growing forever: raw rows older than ~13 months go.
export async function pruneStats() {
  await query(`DELETE FROM site_events WHERE at < now() - interval '400 days'`);
  await query(`DELETE FROM visits WHERE at < now() - interval '400 days'`);
}
