'use client';
import { useMemo, useState } from 'react';
import { useAdmin } from '../store';
import { PageHead, Tabs, Card, Table, Btn, Empty, Modal, RecordForm, Badge, Chips, money, shortDate, copyText } from '../ui';
import { MARKET_FIELDS } from '../forms';

export default function Tools() {
  const initial = typeof window !== 'undefined' ? new URLSearchParams(location.search).get('tab') : null;
  const [tab, setTab] = useState(['post', 'market', 'import'].includes(initial) ? initial : 'post');
  return (
    <>
      <PageHead title="Tools" sub="Shortcuts for the jobs Dawn does every week." />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'post', label: 'Post builder' }, { id: 'market', label: 'Market prices' }, { id: 'import', label: 'Catalog import' }]} />
      {tab === 'post' && <PostBuilder />}
      {tab === 'market' && <Market />}
      {tab === 'import' && <Import />}
    </>
  );
}

// ---------- Cattle Alert post builder ----------
function line(l) {
  const parts = [`${l.head ? `${l.head} ` : ''}${l.name}`];
  if (l.bred_to) parts.push(`bred to ${l.bred_to}`);
  if (l.calving) parts.push(`calving ${l.calving}`);
  if (l.avg_weight) parts.push(`avg ${Number(l.avg_weight).toLocaleString()} lb`);
  if (l.lot && !String(l.name).includes(`Lot ${l.lot}`)) parts.push(`Lot ${l.lot}`);
  let s = parts.join(', ');
  if (l.location) s += `. ${l.location}`;
  return `${s}.`;
}
function PostBuilder() {
  const { data, say } = useAdmin();
  const avail = data.listings.filter((l) => l.status === 'Available');
  const [picked, setPicked] = useState(() => new Set(avail.slice(0, 2).map((l) => l.id)));
  const [where, setWhere] = useState('Cattle Alert');
  const [inc, setInc] = useState({ phone: true, link: true, referral: true });
  const chosen = avail.filter((l) => picked.has(l.id));
  const text = [
    chosen.length > 1 ? 'Couple of good sets just came in.' : chosen.length ? 'Got a good set just in.' : '',
    chosen.map(line).join('\n'),
    inc.phone ? "Give me a call or text at 979-541-6703 and let's visit about these cattle." : '',
    inc.link ? `Price and full details: ${chosen.length === 1 && chosen[0].herdyard_url ? chosen[0].herdyard_url : '[listing link]'}` : '',
    inc.referral ? "Know somebody looking? Send them my way. $50 a head finder's fee when it sells." : '',
  ].filter(Boolean).join('\n\n');
  const toggle = (id) => setPicked((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  return (
    <div className="row">
      <div className="col narrow">
        <Card title="1. Pick listings">
          {avail.length ? avail.map((l) => (
            <label key={l.id} className="field check"><input type="checkbox" checked={picked.has(l.id)} onChange={() => toggle(l.id)} /><span>{l.name}<small>{l.head ? `${l.head} hd · ` : ''}{l.category || 'Available'}</small></span></label>
          )) : <p className="muted">No available listings.</p>}
        </Card>
        <Card title="2. Where it's going">
          <Chips options={['Cattle Alert', "Clay's profile", "CowPimpin' page", 'Instagram', 'TikTok']} value={where} onChange={setWhere} />
          <h3 className="mini">3. Always include</h3>
          <label className="field check"><input type="checkbox" checked={inc.phone} onChange={(e) => setInc({ ...inc, phone: e.target.checked })} /><span>Clay's number</span></label>
          <label className="field check"><input type="checkbox" checked={inc.link} onChange={(e) => setInc({ ...inc, link: e.target.checked })} /><span>Listing link with price</span></label>
          <label className="field check"><input type="checkbox" checked={inc.referral} onChange={(e) => setInc({ ...inc, referral: e.target.checked })} /><span>Referral line</span></label>
        </Card>
      </div>
      <Card className="grow" title="Preview" right={<Badge kind="rust">Clay's voice · {where}</Badge>}>
        <div className="post-preview">{text || 'Pick at least one listing.'}</div>
        <p className="muted small">No prices in the post, since Meta flags live-animal sales. The link carries price and full specs.</p>
        <div className="btn-row">
          <Btn disabled={!chosen.length} onClick={async () => { const ok = await copyText(text); say(ok ? 'Post copied. Paste it into the post.' : 'Could not copy.', !ok); }}>Copy post</Btn>
        </div>
      </Card>
    </div>
  );
}

// ---------- market prices ----------
function Market() {
  const { data, create, update, remove, say } = useAdmin();
  const [edit, setEdit] = useState(null);
  const [calc, setCalc] = useState({ head: '', weight: '', price: '', unit: 'per head' });
  const head = Number(calc.head) || 0; const w = Number(calc.weight) || 0; const p = Number(String(calc.price).replace(/[$,]/g, '')) || 0;
  const value = calc.unit === 'per cwt' ? (p / 100) * w * head : calc.unit === 'per lb' ? p * w * head : p * head;
  return (
    <>
      <div className="info">Prices here are entered by hand from USDA market reports and sale barn results. Always check the report date before quoting a price.</div>
      <div className="row">
        <Card className="grow" pad={false} title="Recent prices" right={<Btn small onClick={() => setEdit({})}>+ Add a price</Btn>}>
          <Table minWidth={640} rows={data.market_prices} onRow={(r) => setEdit(r)}
            empty={<Empty title="No prices entered yet.">Add prices from the latest USDA report or sale barn results so the team can price groups.</Empty>}
            cols={[
              { key: 'class', label: 'Class', w: '26%' },
              { key: 'weight', label: 'Weight', w: '18%' },
              { key: 'barn', label: 'Sale barn / report', w: '22%', render: (r) => (r.url ? <a href={r.url} target="_blank" rel="noopener noreferrer">{r.barn || 'Report'}</a> : r.barn || '—') },
              { key: 'price_range', label: 'Price range', w: '18%' },
              { key: 'report_date', label: 'Report date', w: '16%', render: (r) => shortDate(r.report_date) },
            ]} />
        </Card>
        <Card className="narrow" title="Price a group">
          <div className="form-grid">
            <label className="field half"><span className="field-l">Head</span><input inputMode="numeric" value={calc.head} onChange={(e) => setCalc({ ...calc, head: e.target.value })} /></label>
            <label className="field half"><span className="field-l">Avg weight (lb)</span><input inputMode="numeric" value={calc.weight} onChange={(e) => setCalc({ ...calc, weight: e.target.value })} /></label>
            <label className="field half"><span className="field-l">Price ($)</span><input inputMode="decimal" value={calc.price} onChange={(e) => setCalc({ ...calc, price: e.target.value })} /></label>
            <label className="field half"><span className="field-l">Priced</span><select value={calc.unit} onChange={(e) => setCalc({ ...calc, unit: e.target.value })}><option>per head</option><option>per cwt</option><option>per lb</option></select></label>
          </div>
          <dl className="kv boxed">
            <div><dt>Group value</dt><dd>{value ? money(value) : '—'}</dd></div>
            <div><dt>Per head</dt><dd>{value && head ? money(value / head) : '—'}</dd></div>
          </dl>
        </Card>
      </div>
      {edit && (
        <Modal title={edit.id ? 'Edit price' : 'Add a price'} onClose={() => setEdit(null)}>
          <RecordForm fields={MARKET_FIELDS} initial={edit} onCancel={() => setEdit(null)} submitLabel="Save"
            danger={edit.id ? <Btn kind="danger" onClick={async () => { await remove('market_prices', edit.id); setEdit(null); }}>Delete</Btn> : null}
            onSubmit={async (v) => { if (edit.id) await update('market_prices', edit.id, v); else await create('market_prices', v); say('Saved.'); setEdit(null); }} />
        </Modal>
      )}
    </>
  );
}

// ---------- sale catalog import (CSV) ----------
function parseCsv(text) {
  const rows = []; let row = []; let cell = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => String(x).trim()));
}
const TARGETS = [
  ['', 'Skip this column'], ['name', 'Group name'], ['category', 'Category'], ['breed', 'Breed'], ['head', 'Head count'],
  ['price', 'Price'], ['price_unit', 'Priced (per head…)'], ['status', 'Status'], ['avg_weight', 'Avg weight'], ['age', 'Age / mouth'],
  ['bred_to', 'Bred to'], ['calving', 'Calving window'], ['location', 'Location'], ['details', 'Short description'],
  ['reg_assoc', 'Registration association'], ['reg_no', 'Registration number'], ['sire', 'Sire'], ['dam', 'Dam'], ['epds', 'EPDs'],
  ['lot', 'Catalog lot #'], ['herdyard_url', 'HerdYard link'], ['notes', 'Notes'],
];
function guess(h) {
  const s = h.toLowerCase();
  const rules = [[/lot/, 'lot'], [/sire/, 'sire'], [/dam/, 'dam'], [/reg/, 'reg_no'], [/epd|bw|ww|yw/, 'epds'], [/head|count|qty/, 'head'], [/price|asking/, 'price'],
    [/breed/, 'breed'], [/categ|class|type/, 'category'], [/weight|wt/, 'avg_weight'], [/bred to/, 'bred_to'], [/calv/, 'calving'], [/locat|town|city/, 'location'],
    [/name|title|group/, 'name'], [/age|mouth/, 'age'], [/status/, 'status'], [/note|desc/, 'notes'], [/url|link/, 'herdyard_url']];
  for (const [re, t] of rules) if (re.test(s)) return t;
  return '';
}
function Import() {
  const { reload, say, go } = useAdmin();
  const [file, setFile] = useState(null);
  const [grid, setGrid] = useState(null);
  const [map, setMap] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function onFile(e) {
    const f = e.target.files?.[0];
    setErr(''); if (!f) return;
    if (!/\.csv$/i.test(f.name)) { setErr('Save the spreadsheet as CSV first (in Excel: File › Save As › CSV), then pick that file.'); return; }
    const rows = parseCsv(await f.text());
    if (rows.length < 2) { setErr('That file has no rows under the header.'); return; }
    setFile(f); setGrid(rows); setMap(rows[0].map(guess));
  }
  const records = useMemo(() => {
    if (!grid) return [];
    return grid.slice(1).map((r) => {
      const o = {};
      map.forEach((t, i) => { if (t && r[i] !== undefined && String(r[i]).trim()) o[t] = o[t] ? `${o[t]} · ${String(r[i]).trim()}` : String(r[i]).trim(); });
      if (!o.name) o.name = o.lot ? `Lot ${o.lot}${o.breed ? ` · ${o.breed}` : ''}` : o.category || '';
      if (!o.status || !['Available', 'Pending', 'Sold'].includes(o.status)) o.status = 'Available';
      return o;
    });
  }, [grid, map]);
  const ready = records.filter((r) => r.name);
  const noPrice = ready.filter((r) => !r.price).length;
  async function run() {
    setBusy(true); setErr('');
    try {
      const res = await fetch('/api/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rows: ready }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || 'Import failed.');
      await reload('listings');
      say(`Created ${j.created} listings.`);
      go('/admin/listings');
    } catch (e) { setErr(e.message); setBusy(false); }
  }
  const step = !grid ? 1 : 2;
  return (
    <>
      <div className="steps">
        {['Upload the sheet', 'Match the columns', 'Review and create'].map((t, i) => (
          <div key={t} className={`step ${i + 1 < step ? 'done' : i + 1 === step ? 'now' : ''}`}><span>{i + 1 < step ? '✓' : i + 1}</span>{t}</div>
        ))}
      </div>
      <Card>
        <div className="file-row">
          <span className="file-ic">CSV</span>
          <span className="grow-1">{file ? <><strong>{file.name}</strong><span className="muted small block">{grid.length - 1} rows</span></> : <><strong>Pick a sale catalog or listings sheet</strong><span className="muted small block">CSV file. From Excel or Google Sheets, save or download as CSV first.</span></>}</span>
          <label className="btn btn-ghost btn-sm file-btn">{file ? 'Replace file' : 'Choose file'}<input type="file" accept=".csv,text/csv" onChange={onFile} /></label>
        </div>
        {err && <p className="form-err" role="alert">{err}</p>}
      </Card>
      {grid && (
        <>
          <Card pad={false} title="Match the columns">
            <Table minWidth={620} rows={grid[0].map((h, i) => ({ id: i, h }))}
              cols={[
                { key: 'h', label: 'Column in your sheet', w: '24%', render: (r) => <strong>{r.h || `Column ${r.id + 1}`}</strong> },
                { key: 'ex', label: 'Example', w: '24%', render: (r) => <span className="muted">{grid[1]?.[r.id] || '—'}</span> },
                { key: 'to', label: 'Goes to', w: '34%', render: (r) => (
                  <select aria-label={`Field for ${r.h}`} value={map[r.id]} onChange={(e) => setMap((m) => m.map((x, j) => (j === r.id ? e.target.value : x)))}>
                    {TARGETS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>) },
                { key: 'ok', label: 'Check', w: '18%', render: (r) => (map[r.id] ? <Badge kind="green">Matched</Badge> : <Badge>Skipped</Badge>) },
              ]} />
          </Card>
          <div className="card pad bar-row">
            <span><strong>{ready.length} ready.</strong> {noPrice ? `${noPrice} have no price yet; you can add prices after.` : 'All rows have a price.'} {records.length - ready.length ? `${records.length - ready.length} rows have no name and will be skipped.` : ''}</span>
            <Btn onClick={run} disabled={busy || !ready.length}>{busy ? 'Creating…' : `Create ${ready.length} listings`}</Btn>
          </div>
        </>
      )}
    </>
  );
}
