'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../store';
import { PageHead, Card, Chips, Empty, Badge, Btn, copyText, downloadCsv } from '../ui';
import UsMap from '../us-map';

// Website stats: who visits, from where, what they look at and tap, and what turns into a lead.
const RANGES = [{ id: 'today', label: 'Today' }, { id: '7d', label: '7 days' }, { id: '30d', label: '30 days' }, { id: '90d', label: '90 days' }, { id: '365d', label: 'Year' }];
const PAGE_NAMES = { '/': 'Home', '/cattle': 'Cattle for sale', '/sell': 'Sell your cattle', '/merch': 'Merch' };
const pageName = (p) => PAGE_NAMES[p] || p;
const SECTION_NAMES = { shop: 'Cattle for sale', cattle: 'Cattle for sale', about: 'About Clay', 'finders-fee': "Finder's fee", sell: 'Sell your cattle', contact: 'Contact', faq: 'Questions' };
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const KIND_NAMES = { call: 'Call', text: 'Text', email: 'Email', social: 'Social', herdyard: 'HerdYard', outbound: 'Other site', link: 'Link', button: 'Button' };
const fmt = (n) => (Number(n) || 0).toLocaleString('en-US');
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
function dur(ms) {
  const s = Math.round((Number(ms) || 0) / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  return m < 60 ? `${m}m ${String(s % 60).padStart(2, '0')}s` : `${Math.floor(m / 60)}h ${m % 60}m`;
}
const flag = (cc) => (cc && cc.length === 2 ? String.fromCodePoint(...[...cc.toUpperCase()].map((c) => 127397 + c.charCodeAt(0))) : '🌐');
const countryName = (cc) => { try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(cc); } catch { return cc; } };

export default function Stats() {
  const [range, setRange] = useState('30d');
  const [s, setS] = useState(null);
  const [err, setErr] = useState('');
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let on = true;
    api(`/api/stats?range=${range}`).then((r) => { if (on) { setS(r); setErr(''); } }).catch((e) => on && setErr(e.message));
    return () => { on = false; };
  }, [range, tick]);
  // Live visitors refresh every 30 seconds.
  useEffect(() => { const t = setInterval(() => setTick((x) => x + 1), 30000); return () => clearInterval(t); }, []);

  const head = (
    <PageHead title="Website stats" sub="Who visits the site, from where, and what they do."
      actions={s ? <Btn small kind="ghost" className="hide-sm" onClick={() => downloadCsv(`site-stats-${range}.csv`, ['Date', 'Visitors', 'Page views'], s.byDay.map((d) => [d.d, d.visitors, d.views]))}>Export</Btn> : null} />
  );
  if (err) return <>{head}<Card><p className="err">{err}</p></Card></>;
  if (!s) return <>{head}<div className="st-loading" aria-busy="true">Loading stats…</div></>;
  const t = s.now;
  const none = t.views === 0;
  return (
    <>
      {head}
      <div className="st-bar">
        <Chips options={RANGES.map((r) => r.label)} value={RANGES.find((r) => r.id === range).label} onChange={(l) => setRange(RANGES.find((r) => r.label === l).id)} />
        <Live live={s.live} />
      </div>
      {none && (
        <Card><Empty title={range === 'today' ? 'No visitors yet today.' : 'No visits in this period yet.'}>
          Stats start counting from the moment this page went live. Your own visits don't count once you've signed in here.
        </Empty></Card>
      )}
      <section className="st-kpis">
        <Kpi label="Visitors" v={fmt(t.visitors)} now={t.visitors} prev={s.prev.visitors} sub={`${fmt(t.new_visitors)} new · ${fmt(Math.max(0, t.visitors - t.new_visitors))} back again`} />
        <Kpi label="Visits" v={fmt(t.sessions)} now={t.sessions} prev={s.prev.sessions} sub={`${t.sessions ? (t.views / t.sessions).toFixed(1) : 0} pages each`} />
        <Kpi label="Page views" v={fmt(t.views)} now={t.views} prev={s.prev.views} />
        <Kpi label="Time on site" v={dur(t.avg_ms)} now={t.avg_ms} prev={s.prev.avg_ms} sub="average visit" />
        <Kpi label="Left after one page" v={`${pct(t.bounces, t.sessions)}%`} now={pct(t.bounces, t.sessions)} prev={pct(s.prev.bounces, s.prev.sessions)} lowerBetter sub="bounce rate" />
        <Kpi label="Leads from the site" v={fmt(t.leads)} now={t.leads} prev={s.prev.leads} tone="rust" sub={s.leadKinds.length ? s.leadKinds.map((k) => `${k.c} ${k.k}`).join(' · ') : 'forms sent'} />
        <Kpi label="Tapped call or text" v={fmt(t.calls + t.texts)} now={t.calls + t.texts} prev={s.prev.calls + s.prev.texts} tone="rust" sub={`${fmt(t.calls)} calls · ${fmt(t.texts)} texts`} />
        <Kpi label="Visits that reached Clay" v={`${pct(t.converted, t.sessions)}%`} now={pct(t.converted, t.sessions)} prev={pct(s.prev.converted, s.prev.sessions)} sub="called, texted or sent a form" />
      </section>

      <Card title={range === 'today' ? 'Visitors by hour' : 'Visitors by day'} right={<span className="muted small">Hover for numbers</span>}>
        <Trend rows={s.byDay} hourly={range === 'today'} days={s.days} />
      </Card>

      <Card title="Where visitors are" right={<span className="muted small">{fmt(s.cities.length)} towns · {fmt(s.countries.length)} countr{s.countries.length === 1 ? 'y' : 'ies'}</span>}>
        <div className="st-geo">
          <div className="st-map"><UsMap regions={s.regions} cities={s.cities.filter((c) => c.country === 'US')} /></div>
          <div className="st-geo-lists">
            <Bars title="States" rows={s.regions.map((r) => ({ k: r.k, c: r.c }))} max={8} empty="No US visitors yet." />
            <Bars title="Towns" rows={s.cities.map((c) => ({ k: `${c.k}${c.region ? `, ${c.region}` : ''}`, c: c.c }))} max={8} empty="No towns yet." />
            <Bars title="Countries" rows={s.countries.map((c) => ({ k: c.k === 'Unknown' ? 'Unknown' : `${flag(c.k)} ${countryName(c.k)}`, c: c.c }))} max={6} empty="—" />
          </div>
        </div>
      </Card>

      <div className="st-two">
        <Card title="When people visit" right={<span className="muted small">Texas time</span>}><WeekGrid grid={s.grid} /></Card>
        <Card title="From visit to lead"><Funnel f={s.funnel} /></Card>
      </div>


      <div className="st-two">
        <Card title="Where they came from">
          <Bars rows={s.sources.map((r) => ({ k: r.k, c: r.c }))} unit="visits" empty="No visits yet." />
          {s.campaigns.length > 0 && <Bars title="Campaigns" rows={s.campaigns.map((r) => ({ k: `${r.k}${r.s ? ` (${r.s})` : ''}`, c: r.c }))} unit="visits" />}
          <LinkMaker />
        </Card>
        <Card title="Pages">
          <div className="st-table">
            <table><thead><tr><th>Page</th><th>Views</th><th className="hide-sm">Visitors</th><th>Time</th><th className="hide-sm">Scrolled</th></tr></thead>
              <tbody>{s.pages.map((p) => (
                <tr key={p.path}><td><strong>{pageName(p.path)}</strong>{!PAGE_NAMES[p.path] && p.title ? <span className="muted small block">{p.title}</span> : null}</td>
                  <td>{fmt(p.views)}</td><td className="hide-sm">{fmt(p.visitors)}</td><td>{dur(p.avg_ms)}</td><td className="hide-sm">{Math.round(p.scroll || 0)}%</td></tr>
              ))}</tbody></table>
            {!s.pages.length && <p className="muted">No page views yet.</p>}
          </div>
          <div className="st-split">
            <Bars title="First page they saw" rows={s.entries.map((r) => ({ k: pageName(r.path), c: r.c }))} max={5} />
            <Bars title="Last page before leaving" rows={s.exits.map((r) => ({ k: pageName(r.path), c: r.c }))} max={5} />
          </div>
        </Card>
      </div>

      <div className="st-two">
        <Card title="Cattle people looked at">
          <Bars rows={s.listings.map((r) => ({ k: r.k, c: r.c, sub: `${fmt(r.v)} people` }))} unit="taps" max={12} empty="No listing taps yet. They show here when people tap a listing on the Cattle page." />
        </Card>
        <Card title="What people tap">
          <Bars rows={s.taps.map((r) => ({ k: r.label || KIND_NAMES[r.kind] || r.kind, c: r.c, tag: KIND_NAMES[r.kind] }))} unit="taps" max={12} empty="No taps yet." />
        </Card>
      </div>

      <div className="st-two">
        <Card title="Forms">
          {s.forms.length ? (
            <div className="st-table"><table><thead><tr><th>Form</th><th>Started</th><th>Sent</th><th>Finished</th></tr></thead>
              <tbody>{s.forms.map((f) => <tr key={f.k}><td>{f.k}</td><td>{fmt(f.started)}</td><td>{fmt(f.sent)}</td><td>{pct(f.sent, f.started)}%</td></tr>)}</tbody></table></div>
          ) : <p className="muted">Nobody has started a form in this period.</p>}
          {s.leadKinds.length > 0 && <p className="muted small">Leads sent: {s.leadKinds.map((k) => `${k.c} ${k.k.toLowerCase()}`).join(', ')}.</p>}
        </Card>
        <Card title="How far down the home page" right={<span className="muted small">of {fmt(s.homeViews)} home page views</span>}>
          <Bars rows={s.sections.map((r) => ({ k: SECTION_NAMES[r.k] || r.k, c: r.c })).sort((a, b) => b.c - a.c)} total={s.homeViews} showPct empty="No home page views yet." />
        </Card>
      </div>

      <Card title="Their devices">
        <div className="st-devices">
          <Bars title="Device" rows={s.devices.map((r) => ({ k: r.k, c: r.c }))} showPct total={sum(s.devices)} />
          <Bars title="Screen" rows={s.screens.map((r) => ({ k: r.k, c: r.c }))} showPct total={sum(s.screens)} />
          <Bars title="Phone or computer type" rows={s.oses.map((r) => ({ k: r.k, c: r.c }))} showPct total={sum(s.oses)} />
          <Bars title="Browser" rows={s.browsers.map((r) => ({ k: r.k, c: r.c }))} showPct total={sum(s.browsers)} />
          <Bars title="Language" rows={s.langs.map((r) => ({ k: langName(r.k), c: r.c }))} showPct total={sum(s.langs)} />
        </div>
      </Card>
      <p className="muted small st-foot">Counted on the website itself: no cookies, and no names, emails or IP addresses are stored. Location is the town their internet provider reports, so it can be off by a town or two. Visits from people signed in here are left out.</p>
    </>
  );
}

const sum = (list) => list.reduce((a, r) => a + r.c, 0);
function langName(k) { try { return new Intl.DisplayNames(['en'], { type: 'language' }).of(k); } catch { return k; } }

function Kpi({ label, v, now, prev, sub, tone, lowerBetter }) {
  let delta = null;
  if (prev > 0 && now !== prev) {
    const d = Math.round(((now - prev) / prev) * 100);
    const good = lowerBetter ? d < 0 : d > 0;
    delta = <span className={`st-delta ${good ? 'up' : 'down'}`} title="Compared with the period before">{d > 0 ? '▲' : '▼'} {Math.abs(d)}%</span>;
  }
  return (
    <div className={`stat st-kpi${tone ? ` t-${tone}` : ''}`}>
      <span className="stat-l">{label}</span>
      <strong className="stat-v">{v} {delta}</strong>
      {sub && <span className="stat-sub">{sub}</span>}
    </div>
  );
}

function Live({ live }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="st-live">
      <button type="button" className={`st-live-pill${live.length ? ' on' : ''}`} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="st-dot" aria-hidden="true" />{live.length} on the site now
      </button>
      {open && (
        <div className="st-live-pop">
          {live.length ? live.map((l, i) => (
            <p key={i}><strong>{pageName(l.path)}</strong><span className="muted small block">{[l.city && `${l.city}${l.region ? `, ${l.region}` : ''}`, l.device, l.source].filter(Boolean).join(' · ')}</span></p>
          )) : <p className="muted small">Nobody in the last 5 minutes.</p>}
        </div>
      )}
    </div>
  );
}

// Visitors over time: one series, a line with a soft area, crosshair tooltip.
function Trend({ rows, hourly, days }) {
  const [hover, setHover] = useState(null);
  const ref = useRef(null);
  const series = useMemo(() => {
    const map = new Map(rows.map((r) => [r.d, r]));
    const out = [];
    if (hourly) {
      const h = new Date().toLocaleString('en-US', { timeZone: 'America/Chicago', hour: '2-digit', hour12: false });
      for (let i = 0; i <= Number(h) % 24; i++) { const k = String(i).padStart(2, '0'); out.push({ d: k, label: `${(i % 12) || 12}${i < 12 ? 'am' : 'pm'}`, ...(map.get(k) || { visitors: 0, views: 0 }) }); }
    } else {
      const today = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Chicago' }));
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date(today); d.setDate(d.getDate() - i);
        const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        out.push({ d: k, label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), ...(map.get(k) || { visitors: 0, views: 0 }) });
      }
    }
    return out;
  }, [rows, hourly, days]);
  const W = 900, H = 220, L = 36, R = 10, T = 12, B = 26;
  const max = Math.max(4, ...series.map((r) => r.visitors));
  const nice = Math.ceil(max / 4) * 4;
  const x = (i) => L + (series.length < 2 ? (W - L - R) / 2 : (i * (W - L - R)) / (series.length - 1));
  const y = (v) => T + (H - T - B) * (1 - v / nice);
  const line = series.map((r, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(r.visitors).toFixed(1)}`).join('');
  const area = `${line}L${x(series.length - 1)},${y(0)}L${x(0)},${y(0)}Z`;
  const ticks = [0, nice / 4, nice / 2, (3 * nice) / 4, nice];
  const every = Math.ceil(series.length / 8);
  function move(e) {
    const box = ref.current.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    let best = 0; for (let i = 0; i < series.length; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    setHover(best);
  }
  const hv = hover !== null ? series[hover] : null;
  return (
    <div className="st-trend">
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Visitors over time" onMouseMove={move} onMouseLeave={() => setHover(null)} onTouchStart={(e) => move(e.touches[0])}>
        {ticks.map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="st-grid" /><text x={L - 8} y={y(v) + 4} className="st-axis" textAnchor="end">{v}</text></g>)}
        {series.map((r, i) => ((i % every === 0 && series.length - 1 - i >= every / 2) || i === series.length - 1) && <text key={r.d} x={x(i)} y={H - 6} className="st-axis" textAnchor="middle">{r.label}</text>)}
        <path d={area} className="st-area" />
        <path d={line} className="st-line" />
        {hv && <><line x1={x(hover)} x2={x(hover)} y1={T} y2={y(0)} className="st-cross" /><circle cx={x(hover)} cy={y(hv.visitors)} r="5" className="st-pt" /></>}
      </svg>
      {hv && <div className="st-tip" style={{ left: `${(x(hover) / W) * 100}%` }}><strong>{hv.label}</strong><span>{fmt(hv.visitors)} visitor{hv.visitors === 1 ? '' : 's'}</span><span className="muted">{fmt(hv.views)} page views</span></div>}
    </div>
  );
}

// Horizontal bars: label, count, share of the biggest.
export function Bars({ title, rows, max = 10, unit, empty, showPct, total }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, max);
  const top = Math.max(1, ...rows.map((r) => r.c));
  return (
    <div className="st-bars">
      {title && <h4>{title}</h4>}
      {!rows.length ? <p className="muted small">{empty || 'Nothing yet.'}</p> : (
        <ul>
          {shown.map((r, i) => (
            <li key={`${r.k}-${i}`} title={`${r.k}: ${fmt(r.c)}${unit ? ` ${unit}` : ''}`}>
              <span className="st-bar-k">{r.k}{r.tag && r.tag !== r.k ? <span className="st-tag">{r.tag}</span> : null}{r.sub ? <span className="muted small"> · {r.sub}</span> : null}</span>
              <span className="st-bar-v">{showPct && total ? `${pct(r.c, total)}%` : fmt(r.c)}</span>
              <span className="st-bar-track" aria-hidden="true"><span style={{ width: `${Math.max(2, ((showPct && total ? r.c / total : r.c / top) * 100))}%` }} /></span>
            </li>
          ))}
        </ul>
      )}
      {rows.length > max && <button type="button" className="linkbtn small" onClick={() => setAll((a) => !a)}>{all ? 'Show less' : `Show all ${rows.length}`}</button>}
    </div>
  );
}

// Day × hour heat grid, one hue light→dark.
function WeekGrid({ grid }) {
  const m = new Map(grid.map((g) => [`${g.dow}-${g.hr}`, g.c]));
  const max = Math.max(1, ...grid.map((g) => g.c));
  const busiest = grid.length ? grid.reduce((a, g) => (g.c > a.c ? g : a)) : null;
  const hr = (h) => `${(h % 12) || 12}${h < 12 ? 'a' : 'p'}`;
  return (
    <div className="st-week">
      <div className="st-week-grid" role="img" aria-label="Page views by day and hour">
        <span />
        {Array.from({ length: 24 }, (_, h) => <span key={h} className="st-hr">{h % 3 === 0 ? hr(h) : ''}</span>)}
        {DAYS.map((d, i) => (
          <FragmentRow key={d} day={d}>
            {Array.from({ length: 24 }, (_, h) => {
              const c = m.get(`${i + 1}-${h}`) || 0;
              const a = c ? 0.12 + 0.88 * (c / max) : 0;
              return <span key={h} className="st-cell" style={{ background: c ? `rgba(180,83,42,${a.toFixed(2)})` : undefined }} title={`${d} ${hr(h)}m: ${c} page view${c === 1 ? '' : 's'}`} />;
            })}
          </FragmentRow>
        ))}
      </div>
      <div className="st-legend"><span className="muted small">Fewer</span><span className="st-ramp" aria-hidden="true" /><span className="muted small">More</span>
        {busiest && <span className="small st-busy">Busiest: <strong>{DAYS[busiest.dow - 1]} around {hr(busiest.hr)}m</strong></span>}</div>
    </div>
  );
}
function FragmentRow({ day, children }) { return <><span className="st-day">{day}</span>{children}</>; }

function Funnel({ f }) {
  const steps = [
    ['Visited the site', f.visited], ['Looked at cattle', f.cattle], ['Started a form, call or text', f.reached], ['Reached Clay', f.converted],
  ];
  const top = Math.max(1, f.visited || 0);
  return (
    <ol className="st-funnel">
      {steps.map(([k, v], i) => (
        <li key={k}>
          <span className="st-f-bar" style={{ width: `${Math.max(4, (v / top) * 100)}%` }} />
          <span className="st-f-k">{k}</span><span className="st-f-v">{fmt(v)}{i > 0 && <span className="muted small"> · {pct(v, top)}%</span>}</span>
        </li>
      ))}
      <li className="muted small st-f-note">Visits, not people. "Reached Clay" counts a call or text tap, or a form that went through.</li>
    </ol>
  );
}

// Tracked links: add ?src= so posts on each platform show up by name.
function LinkMaker() {
  const [src, setSrc] = useState('facebook');
  const [page, setPage] = useState('/cattle');
  const url = typeof window !== 'undefined' ? `${location.origin}${page}?src=${encodeURIComponent(src)}` : '';
  return (
    <div className="st-link">
      <h4>Make a tracked link</h4>
      <p className="muted small">Use this link when you post, and visits from it show up by name above.</p>
      <div className="st-link-row">
        <select value={page} onChange={(e) => setPage(e.target.value)} aria-label="Page">{Object.entries(PAGE_NAMES).map(([p, n]) => <option key={p} value={p}>{n}</option>)}</select>
        <select value={src} onChange={(e) => setSrc(e.target.value)} aria-label="Where you'll post it">{['facebook', 'instagram', 'tiktok', 'youtube', 'herdyard', 'cattle-alert', 'craigslist', 'email', 'flyer', 'text'].map((x) => <option key={x}>{x}</option>)}</select>
        <Btn small onClick={async () => { await copyText(url); }}>Copy link</Btn>
      </div>
      <code className="st-url">{url}</code>
    </div>
  );
}
