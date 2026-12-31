'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, useAdmin } from '../store';
import { PageHead, Card, Chips, Empty, Badge, downloadCsv } from '../ui';
import UsMap, { stateName } from '../us-map';
import { Bars } from './Stats';

// Phone calls to the tracked sales line, from the Sandhills call log export.
// Upload the export once a month; every chart on this page redraws from what's been uploaded.
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const BANDS = [['Under 30 sec', 0, 30], ['30 to 60 sec', 30, 60], ['1 to 2 min', 60, 120], ['2 to 3 min', 120, 180], ['3 min or more', 180, Infinity]];
const fmt = (n) => (Number(n) || 0).toLocaleString('en-US');
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const hr = (h) => `${(h % 12) || 12}${h < 12 ? 'a' : 'p'}`;
function dur(sec) {
  const s = Math.round(Number(sec) || 0);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  return m < 60 ? `${m}m ${String(s % 60).padStart(2, '0')}s` : `${Math.floor(m / 60)}h ${m % 60}m`;
}
const clock = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
const dayOf = (at) => new Date(Number(at.slice(0, 4)), Number(at.slice(5, 7)) - 1, Number(at.slice(8, 10)));
const monthLabel = (ym) => new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
function when(at) {
  const d = dayOf(at), h = Number(at.slice(11, 13));
  return `${d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}, ${(h % 12) || 12}:${at.slice(14, 16)} ${h < 12 ? 'AM' : 'PM'}`;
}
const median = (list) => { if (!list.length) return 0; const s = [...list].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// ---------- reading the export ----------
function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  const t = text.replace(/^\ufeff/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some((x) => x.trim())) rows.push(row); row = []; }
    else cell += c;
  }
  row.push(cell); if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}
// "12/7/2026 2:47 PM" → "2026-12-07T14:47"
function readTime(v) {
  const m = String(v || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::\d{2})?\s*([AP]M)?$/i);
  if (!m) return null;
  let h = Number(m[4]);
  if (m[6]) { h %= 12; if (/p/i.test(m[6])) h += 12; }
  if (h > 23) return null;
  return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}T${String(h).padStart(2, '0')}:${m[5]}`;
}
function readLength(v) {
  const p = String(v || '').trim().split(':').map(Number);
  if (!p.length || p.length > 3 || p.some((n) => !Number.isInteger(n) || n < 0)) return null;
  return p.reduce((a, n) => a * 60 + n, 0);
}
const NEEDED = ['CallID', 'Caller', 'CallTime', 'Duration', 'Status'];
function readExport(text) {
  const grid = parseCsv(text);
  if (grid.length < 2) return { error: 'That file has no calls in it.' };
  const head = grid[0].map((h) => h.trim().toLowerCase());
  const col = (name) => head.indexOf(name.toLowerCase());
  const missing = NEEDED.filter((n) => col(n) < 0);
  if (missing.length) return { error: `That doesn't look like the Sandhills call log export. It's missing: ${missing.join(', ')}.` };
  const get = (r, name) => { const i = col(name); return i < 0 ? '' : String(r[i] ?? '').trim(); };
  const rows = [];
  for (let i = 1; i < grid.length; i++) {
    const r = grid[i];
    const at = readTime(get(r, 'CallTime')), len = readLength(get(r, 'Duration')), id = Number(get(r, 'CallID'));
    if (!Number.isSafeInteger(id) || id <= 0) return { error: `Row ${i + 1}: the CallID is missing.` };
    if (!at) return { error: `Row ${i + 1}: can't read the call time "${get(r, 'CallTime')}".` };
    if (len === null) return { error: `Row ${i + 1}: can't read the call length "${get(r, 'Duration')}".` };
    const name = get(r, 'CallerName');
    rows.push({
      call_id: id, caller: get(r, 'Caller'), caller_name: /^unknown$/i.test(name) ? '' : name, number_called: get(r, 'NumberCalled'),
      line_name: get(r, 'Name'), at, duration_sec: len, status: get(r, 'Status'), city: get(r, 'CallerCity'), state: get(r, 'CallerState'),
      country: get(r, 'CallerCountryName'), recording_url: get(r, 'CallRecording'), campaign: get(r, 'CampaignName'),
    });
  }
  return { rows };
}

export default function Calls() {
  const { say } = useAdmin();
  const [calls, setCalls] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [month, setMonth] = useState('all');

  const load = useCallback(async () => {
    try { const r = await api('/api/calls'); setCalls(r.rows); setErr(''); } catch (e) { setErr(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function onFile(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (!/\.csv$/i.test(f.name)) { say('Pick the CSV file from Sandhills (Export Call Log).', true); return; }
    const parsed = readExport(await f.text());
    if (parsed.error) { say(parsed.error, true); return; }
    setBusy(true);
    try {
      const r = await api('/api/calls', { method: 'POST', body: { rows: parsed.rows } });
      await load();
      setMonth('all');
      say(r.updated ? `${fmt(r.added)} new call${r.added === 1 ? '' : 's'} added. ${fmt(r.updated)} were already here.` : `${fmt(r.added)} call${r.added === 1 ? '' : 's'} added.`);
    } catch (x) { say(x.message, true); }
    setBusy(false);
  }
  const upload = (
    <label className={`btn btn-primary btn-sm file-btn${busy ? ' is-busy' : ''}`}>{busy ? 'Uploading…' : 'Upload call log'}<input type="file" accept=".csv,text/csv" onChange={onFile} disabled={busy} /></label>
  );

  const months = useMemo(() => [...new Set((calls || []).map((c) => c.at.slice(0, 7)))].sort().reverse(), [calls]);
  const rows = useMemo(() => (calls || []).filter((c) => month === 'all' || c.at.slice(0, 7) === month), [calls, month]);
  const s = useMemo(() => summarize(rows), [rows]);

  const head = (
    <PageHead title="Phone calls" sub="Calls to the tracked sales line: where they come from, when, and how long they last."
      actions={<>{calls?.length ? <button type="button" className="btn btn-ghost btn-sm hide-sm" onClick={() => downloadCsv(`phone-calls-${month}.csv`, ['Time', 'Number', 'Caller ID name', 'City', 'State', 'Country', 'Seconds', 'Status'], rows.map((c) => [c.at.replace('T', ' '), c.caller, c.caller_name, c.city, c.state, c.country, c.duration_sec, c.status]))}>Export</button> : null}{upload}</>} />
  );
  if (err) return <>{head}<Card><p className="err">{err}</p></Card></>;
  if (!calls) return <>{head}<div className="st-loading" aria-busy="true">Loading calls…</div></>;
  if (!calls.length) {
    return <>{head}<Card><Empty title="No calls uploaded yet.">In Sandhills, open the call stats for the sales line and choose Export Call Log. Then press Upload call log here and pick that file. Do the same each month; calls that are already here aren't counted twice.</Empty></Card></>;
  }
  const first = rows.length ? rows[rows.length - 1].at : '', last = rows.length ? rows[0].at : '';
  return (
    <>
      {head}
      <div className="st-bar">
        <Chips options={[{ id: 'all', label: 'All time' }, ...months.slice(0, 12).map((m) => ({ id: m, label: monthLabel(m) }))]} value={month} onChange={setMonth} />
        {rows.length > 0 && <span className="muted small">{dayOf(first).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} to {dayOf(last).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>}
      </div>

      <section className="st-kpis">
        <Kpi label="Calls" v={fmt(s.total)} sub={`${fmt(s.callers)} different numbers`} />
        <Kpi label="Answered" v={`${pct(s.answered, s.total)}%`} sub={`${fmt(s.answered)} of ${fmt(s.total)}`} />
        <Kpi label="Missed" v={fmt(s.missed)} tone={s.missed ? 'rust' : undefined} sub={s.missedDay ? `most on ${s.missedDay}` : 'none'} />
        <Kpi label="Time on the phone" v={dur(s.seconds)} sub="all calls added up" />
        <Kpi label="Typical call" v={dur(s.median)} sub="half of answered calls ran longer" />
        <Kpi label="Longest call" v={dur(s.longest)} sub={s.longestWho} />
        <Kpi label="Called more than once" v={fmt(s.repeat)} sub="phone numbers" />
        <Kpi label="Busiest time" v={s.busiest ? `${DAYS[s.busiest.dow]} ${hr(s.busiest.hr)}m` : '—'} sub={s.busiest ? `${s.busiest.c} call${s.busiest.c === 1 ? '' : 's'} in that hour` : ''} />
      </section>

      <Card title={s.byMonth ? 'Calls by month' : 'Calls by day'} right={<span className="muted small"><span className="cl-sw" />Answered <span className="cl-sw miss" />Missed</span>}>
        <DayBars rows={s.days} />
      </Card>

      <Card title="Where callers are" right={<span className="muted small">{fmt(s.states.length)} state{s.states.length === 1 ? '' : 's'} · {fmt(s.towns.length)} towns</span>}>
        <div className="st-geo">
          <div className="st-map"><UsMap regions={s.states.map((r) => ({ k: r.k, c: r.c }))} cities={[]} unit="call" dotsNote={false} /></div>
          <div className="st-geo-lists">
            <Bars title="States" rows={s.states.map((r) => ({ k: stateName(r.k), c: r.c, sub: dur(r.sec) }))} max={8} unit="calls" empty="No US calls yet." />
            <Bars title="Towns" rows={s.towns} max={8} unit="calls" empty="No towns yet." />
            {s.abroad.length > 0 && <Bars title="Outside the US" rows={s.abroad} max={6} unit="calls" />}
          </div>
        </div>
        <p className="muted small">Location is where the caller's phone number is registered, which isn't always where they are.</p>
      </Card>

      <div className="st-two">
        <Card title="When calls come in" right={<span className="muted small">Times as Sandhills recorded them</span>}><CallGrid grid={s.grid} /></Card>
        <Card title="How long calls last">
          <Bars rows={s.bands} max={5} unit="calls" showPct={false} />
          <p className="muted small">Missed calls count by how long they rang.</p>
        </Card>
      </div>

      <Card title="Every call" right={<span className="muted small">{fmt(rows.length)} calls, newest first</span>}>
        <div className="st-table">
          <table><thead><tr><th>Time</th><th>Number</th><th className="hide-sm">Caller ID name</th><th>From</th><th>Length</th><th>Status</th><th className="hide-sm">Recording</th></tr></thead>
            <tbody>{rows.slice(0, 500).map((c) => (
              <tr key={c.id}>
                <td>{when(c.at)}</td>
                <td>{c.caller || '—'}</td>
                <td className="hide-sm">{c.caller_name || <span className="muted">—</span>}</td>
                <td>{[c.city, c.state].filter(Boolean).join(', ') || c.country || '—'}</td>
                <td>{clock(c.duration_sec)}</td>
                <td><Badge kind={c.status === 'Answered' ? 'green' : 'amber'}>{c.status || '—'}</Badge></td>
                <td className="hide-sm">{/^https:\/\//i.test(c.recording_url || '') ? <a href={c.recording_url} target="_blank" rel="noopener noreferrer">Listen</a> : <span className="muted">—</span>}</td>
              </tr>
            ))}</tbody></table>
          {rows.length > 500 && <p className="muted small">Showing the newest 500. Export has them all.</p>}
        </div>
      </Card>
      <p className="muted small st-foot">From the Sandhills call log export. Upload the new export each month; a call that's already here is matched by its Sandhills call number and isn't counted twice.</p>
    </>
  );
}

function summarize(rows) {
  const answered = rows.filter((c) => c.status === 'Answered');
  const tally = (list, key) => { const m = new Map(); list.forEach((c) => { const k = key(c); if (k) m.set(k, (m.get(k) || 0) + 1); }); return [...m].map(([k, c]) => ({ k, c })).sort((a, b) => b.c - a.c || String(a.k).localeCompare(String(b.k))); };
  const us = rows.filter((c) => c.state);
  const secByState = new Map(); us.forEach((c) => secByState.set(c.state, (secByState.get(c.state) || 0) + c.duration_sec));
  const dow = (c) => (dayOf(c.at).getDay() + 6) % 7;
  const gm = new Map(); rows.forEach((c) => { const k = `${dow(c)}-${Number(c.at.slice(11, 13))}`; gm.set(k, (gm.get(k) || 0) + 1); });
  const grid = [...gm].map(([k, c]) => ({ dow: Number(k.split('-')[0]), hr: Number(k.split('-')[1]), c }));
  const longest = rows.reduce((a, c) => (c.duration_sec > (a?.duration_sec ?? -1) ? c : a), null);
  const missedDays = tally(rows.filter((c) => c.status !== 'Answered'), (c) => ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'][dow(c)]);

  // One bar per day, or per month once there's more than about two months of calls.
  const days = [];
  let byMonth = false;
  if (rows.length) {
    const a = dayOf(rows[rows.length - 1].at), b = dayOf(rows[0].at);
    byMonth = (b - a) / 864e5 > 62;
    const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}${byMonth ? '' : `-${String(d.getDate()).padStart(2, '0')}`}`;
    const at = new Map();
    for (const d = byMonth ? new Date(a.getFullYear(), a.getMonth(), 1) : new Date(a); d <= b; byMonth ? d.setMonth(d.getMonth() + 1) : d.setDate(d.getDate() + 1)) {
      const row = { k: key(d), answered: 0, missed: 0, label: byMonth ? d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' }) : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }), tick: byMonth ? d.toLocaleDateString('en-US', { month: 'short' }) : (d.getDay() === 1 ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '') };
      at.set(row.k, row); days.push(row);
    }
    rows.forEach((c) => { const r = at.get(c.at.slice(0, byMonth ? 7 : 10)); if (r) r[c.status === 'Answered' ? 'answered' : 'missed']++; });
  }
  const perCaller = tally(rows, (c) => c.caller);
  return {
    total: rows.length, answered: answered.length, missed: rows.length - answered.length,
    seconds: rows.reduce((a, c) => a + c.duration_sec, 0), median: median(answered.map((c) => c.duration_sec)),
    longest: longest ? longest.duration_sec : 0, longestWho: longest ? [longest.caller_name || longest.caller, [longest.city, longest.state].filter(Boolean).join(', ')].filter(Boolean).join(' · ') : '',
    callers: perCaller.length, repeat: perCaller.filter((p) => p.c > 1).length,
    missedDay: missedDays[0]?.k || '', busiest: grid.length ? grid.reduce((a, g) => (g.c > a.c ? g : a)) : null,
    states: tally(us, (c) => c.state).map((r) => ({ ...r, sec: secByState.get(r.k) || 0 })),
    towns: tally(us, (c) => (c.city ? `${c.city}, ${c.state}` : '')),
    abroad: tally(rows.filter((c) => !c.state), (c) => c.country || 'Unknown'),
    bands: BANDS.map(([k, lo, hi]) => ({ k, c: rows.filter((c) => c.duration_sec >= lo && c.duration_sec < hi).length })),
    grid, days, byMonth,
  };
}

function Kpi({ label, v, sub, tone }) {
  return (
    <div className={`stat st-kpi${tone ? ` t-${tone}` : ''}`}>
      <span className="stat-l">{label}</span>
      <strong className="stat-v">{v}</strong>
      {sub && <span className="stat-sub">{sub}</span>}
    </div>
  );
}

// Answered and missed calls stacked, one column per day (or month).
function DayBars({ rows }) {
  const max = Math.max(1, ...rows.map((r) => r.answered + r.missed));
  return (
    <div className="cl-days" role="img" aria-label={`Calls over time: ${rows.filter((r) => r.answered + r.missed).map((r) => `${r.label} ${r.answered + r.missed}`).join(', ')}`}>
      <div className="cl-cols">
        {rows.map((r) => {
          const n = r.answered + r.missed;
          return (
            <div key={r.k} className="cl-col" title={`${r.label}: ${r.answered} answered, ${r.missed} missed`}>
              <span className="cl-n">{n || ''}</span>
              {r.missed > 0 && <span className="cl-seg miss" style={{ height: `${(r.missed / max) * 80}%` }} />}
              {r.answered > 0 && <span className="cl-seg" style={{ height: `${(r.answered / max) * 80}%` }} />}
            </div>
          );
        })}
      </div>
      <div className="cl-ticks">{rows.map((r) => <span key={r.k}>{r.tick}</span>)}</div>
    </div>
  );
}

// Day × hour grid, one hue light→dark.
function CallGrid({ grid }) {
  const m = new Map(grid.map((g) => [`${g.dow}-${g.hr}`, g.c]));
  const max = Math.max(1, ...grid.map((g) => g.c));
  return (
    <div className="st-week">
      <div className="st-week-grid" role="img" aria-label="Calls by day and hour">
        <span />
        {Array.from({ length: 24 }, (_, h) => <span key={h} className="st-hr">{h % 3 === 0 ? hr(h) : ''}</span>)}
        {DAYS.map((d, i) => (
          <Row key={d} day={d}>
            {Array.from({ length: 24 }, (_, h) => {
              const c = m.get(`${i}-${h}`) || 0;
              return <span key={h} className="st-cell" style={{ background: c ? `rgba(180,83,42,${(0.12 + 0.88 * (c / max)).toFixed(2)})` : undefined }} title={`${d} ${hr(h)}m: ${c} call${c === 1 ? '' : 's'}`} />;
            })}
          </Row>
        ))}
      </div>
      <div className="st-legend"><span className="muted small">Fewer</span><span className="st-ramp" aria-hidden="true" /><span className="muted small">More</span></div>
    </div>
  );
}
function Row({ day, children }) { return <><span className="st-day">{day}</span>{children}</>; }
