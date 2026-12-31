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

      <Card title="Tap heat map" right={<span className="muted small">Where people tap on each page</span>}>
        <Heat range={range} pages={s.pages} />
      </Card>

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
function Bars({ title, rows, max = 10, unit, empty, showPct, total }) {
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

// The page itself with a glow where people tap, for computer or phone.
function Heat({ range, pages }) {
  const opts = useMemo(() => {
    const ps = pages.map((p) => p.path);
    for (const p of Object.keys(PAGE_NAMES)) if (!ps.includes(p)) ps.push(p);
    return ps;
  }, [pages]);
  const [path, setPath] = useState('/');
  const [device, setDevice] = useState(() => (typeof window !== 'undefined' && window.innerWidth < 700 ? 'Phone' : 'Computer'));
  const [h, setH] = useState(null);
  const [ready, setReady] = useState(0);
  const frame = useRef(null);
  const canvas = useRef(null);
  const wrap = useRef(null);
  const [scale, setScale] = useState(0.5);
  const W = device === 'Phone' ? 390 : 1280;
  const VH = device === 'Phone' ? 760 : 800;
  useEffect(() => { let on = true; setH(null); api(`/api/stats?heat=1&range=${range}&path=${encodeURIComponent(path)}&device=${device}`).then((r) => on && setH(r)).catch(() => on && setH({ points: [], taps: 0, top: [], scroll: { total: 0 } })); return () => { on = false; }; }, [range, path, device]);
  useEffect(() => {
    const fit = () => { if (wrap.current) setScale(Math.min(1, (wrap.current.clientWidth - 2) / W)); };
    fit(); window.addEventListener('resize', fit); return () => window.removeEventListener('resize', fit);
  }, [W]);
  // The heat layer lives inside the previewed page, so it scrolls with it.
  function loaded() {
    canvas.current = null;
    try {
      const d = frame.current.contentDocument;
      const st = d.createElement('style');
      st.textContent = '.reveal,[data-reveal],.fx,.in{opacity:1!important;transform:none!important}.float-call{display:none!important}html{scroll-behavior:auto!important}';
      d.head.appendChild(st);
      const block = (e) => { if (e.type !== 'wheel' && e.type !== 'scroll') { e.preventDefault(); e.stopPropagation(); } };
      ['click', 'submit', 'mousedown', 'touchend'].forEach((t) => d.addEventListener(t, block, true));
      const c = d.createElement('canvas');
      c.setAttribute('aria-hidden', 'true');
      c.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;z-index:2147483647';
      d.body.appendChild(c);
      canvas.current = c;
      setTimeout(() => setReady((x) => x + 1), 700);
    } catch { /* can't reach into the page */ }
  }
  useEffect(() => {
    const c = canvas.current; if (!c || !h || !c.isConnected) return;
    try {
    const d = c.ownerDocument;
    const docH = Math.min(16000, Math.max(d.documentElement.scrollHeight, d.body.scrollHeight));
    const docW = d.documentElement.clientWidth || W;
    if (docH < 50 || docW < 50) { const t = setTimeout(() => setReady((x) => x + 1), 600); return () => clearTimeout(t); }
    c.width = docW; c.height = docH; c.style.width = `${docW}px`; c.style.height = `${docH}px`;
    const g = c.getContext('2d', { willReadFrequently: true }); g.clearRect(0, 0, docW, docH);
    if (!h.points.length) return;
    // Density: soft circles added up, then colored cool to hot by how many taps overlap.
    const R = device === 'Phone' ? 22 : 30;
    const max = Math.max(...h.points.map((p) => p.c));
    for (const p of h.points) {
      const px = p.x * docW, py = p.y;
      const grd = g.createRadialGradient(px, py, 0, px, py, R);
      const a = Math.min(1, 0.3 + 0.7 * (p.c / max));
      grd.addColorStop(0, `rgba(0,0,0,${a})`); grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd; g.fillRect(px - R, py - R, R * 2, R * 2);
    }
    const img = g.getImageData(0, 0, docW, docH); const px = img.data;
    const stops = [[0, [40, 90, 255]], [0.35, [40, 200, 120]], [0.65, [255, 220, 40]], [1, [230, 40, 30]]];
    const ramp = (v) => { for (let i = 1; i < stops.length; i++) if (v <= stops[i][0]) { const [a0, c0] = stops[i - 1]; const [a1, c1] = stops[i]; const f = (v - a0) / (a1 - a0); return c0.map((x, j) => Math.round(x + (c1[j] - x) * f)); } return stops[stops.length - 1][1]; };
    for (let i = 0; i < px.length; i += 4) {
      const a = px[i + 3] / 255; if (!a) continue;
      const [r, gg, b] = ramp(Math.min(1, a * 1.3)); px[i] = r; px[i + 1] = gg; px[i + 2] = b; px[i + 3] = Math.round(Math.min(1, a * 1.6) * 200);
    }
    g.putImageData(img, 0, 0);
    } catch { /* the preview went away mid-draw */ }
  }, [h, ready, W, device]);
  useEffect(() => { canvas.current = null; }, [path, device]);
  const sc = h?.scroll;
  return (
    <div className="st-heat">
      <div className="st-heat-bar">
        <select value={path} onChange={(e) => setPath(e.target.value)} aria-label="Page">{opts.map((p) => <option key={p} value={p}>{pageName(p)}</option>)}</select>
        <Chips options={['Computer', 'Phone']} value={device} onChange={setDevice} />
        <span className="muted small">{h ? `${fmt(h.taps)} tap${h.taps === 1 ? '' : 's'}` : 'Loading…'}</span>
      </div>
      <div className="st-heat-body">
        <div className="st-heat-view" ref={wrap}>
          <div className="st-heat-stage" style={{ width: W * scale, height: VH * scale }}>
            <div style={{ width: W, height: VH, transform: `scale(${scale})`, transformOrigin: '0 0' }}>
              <iframe ref={frame} key={`${path}-${device}`} src={path} title={`${pageName(path)} with taps`} onLoad={loaded} style={{ width: W, height: VH, border: 0, display: 'block' }} />
            </div>
          </div>
          <p className="muted small">Scroll inside the page to see taps further down.</p>
        </div>
        <aside className="st-heat-side">
          <h4>How far they scrolled</h4>
          {sc && sc.total ? (
            <ul className="st-scroll">{[['A quarter', sc.s25], ['Halfway', sc.s50], ['Three quarters', sc.s75], ['The bottom', sc.s100]].map(([k, v]) => (
              <li key={k}><span>{k}</span><strong>{pct(v, sc.total)}%</strong><span className="st-bar-track"><span style={{ width: `${pct(v, sc.total)}%` }} /></span></li>
            ))}</ul>
          ) : <p className="muted small">No views of this page on a {device.toLowerCase()} yet.</p>}
          <h4>Most tapped here</h4>
          {h?.top?.length ? <ul className="st-toptaps">{h.top.map((x, i) => <li key={i}><span>{x.label}</span><strong>{fmt(x.c)}</strong></li>)}</ul> : <p className="muted small">No taps yet.</p>}
          <div className="st-legend"><span className="muted small">Few taps</span><span className="st-ramp hot" aria-hidden="true" /><span className="muted small">Lots</span></div>
        </aside>
      </div>
    </div>
  );
}
