'use client';
// Search for a seller: sellers on file plus seller leads (picking one makes them a client),
// and add someone new on the spot.
import { useMemo, useRef, useState } from 'react';
import { useAdmin } from './store';

const digits = (p) => String(p || '').replace(/\D/g, '');

export default function SellerPicker({ value, onChange }) {
  const { data, create, update, say } = useAdmin();
  const current = data.sellers.find((s) => String(s.id) === String(value));
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(null);
  const [busy, setBusy] = useState(false);
  const box = useRef(null);
  const same = (a, b) => (digits(a.phone).length >= 10 && digits(a.phone).slice(-10) === digits(b.phone).slice(-10)) || String(a.name || '').trim().toLowerCase() === String(b.name || '').trim().toLowerCase();

  const results = useMemo(() => {
    const t = q.trim().toLowerCase(); const d = digits(q);
    const hit = (x) => !t || String(x.name).toLowerCase().includes(t) || (d.length >= 3 && digits(x.phone).includes(d));
    const sellers = data.sellers.filter(hit).sort((a, b) => a.name.localeCompare(b.name)).map((s) => ({ kind: 'seller', id: s.id, name: s.name, sub: [s.town, s.phone].filter(Boolean).join(' · ') }));
    const forms = data.leads.filter((x) => x.kind === 'Seller' && !x.seller_id && x.status !== 'Lost' && hit(x) && !data.sellers.some((s) => same(s, x)))
      .map((x) => ({ kind: 'form', id: x.id, name: x.name, sub: [x.head ? `${x.head} hd` : '', x.town].filter(Boolean).join(' · '), x }));
    return [...sellers, ...forms].slice(0, 12);
  }, [q, data.sellers, data.leads]); // eslint-disable-line react-hooks/exhaustive-deps

  async function pick(r) {
    setOpen(false); setQ('');
    if (r.kind === 'seller') { onChange(r.id); return; }
    setBusy(true);
    try {
      const x = r.x;
      const s = await create('sellers', { name: x.name, phone: x.phone, email: x.email, town: x.town });
      await update('leads', x.id, { seller_id: s.id, status: 'Won' });
      say(`${x.name} is now a seller.`); onChange(s.id);
    } finally { setBusy(false); }
  }
  async function addNew() {
    if (!adding?.name.trim()) return;
    const dup = data.sellers.find((s) => same(s, adding));
    if (dup) { onChange(dup.id); setAdding(null); setOpen(false); setQ(''); return; }
    setBusy(true);
    try { const s = await create('sellers', { name: adding.name.trim(), phone: adding.phone || null }); say(`${s.name} added as a seller.`); onChange(s.id); setAdding(null); setOpen(false); setQ(''); }
    finally { setBusy(false); }
  }

  if (adding) {
    return (
      <div className="bp-add">
        <input autoFocus value={adding.name} onChange={(e) => setAdding({ ...adding, name: e.target.value })} placeholder="Name" aria-label="New seller name" />
        <input value={adding.phone} onChange={(e) => setAdding({ ...adding, phone: e.target.value })} placeholder="Phone (optional)" inputMode="tel" aria-label="New seller phone" />
        <div className="bp-add-acts"><button type="button" className="btn btn-primary btn-sm" disabled={busy || !adding.name.trim()} onClick={addNew}>{busy ? 'Adding…' : 'Add seller'}</button><button type="button" className="linkbtn" onClick={() => setAdding(null)}>Cancel</button></div>
      </div>
    );
  }
  if (current && !open) {
    return <div className="bp-picked"><span><strong>{current.name}</strong>{current.town ? <span className="muted small"> · {current.town}</span> : null}</span><button type="button" className="linkbtn" onClick={() => setOpen(true)}>Change</button></div>;
  }
  return (
    <div className="bp" ref={box} onBlur={(e) => { if (!box.current?.contains(e.relatedTarget)) setTimeout(() => setOpen(false), 120); }}>
      <input type="search" value={q} autoFocus={!!(current && open)} placeholder="Type a name or phone…" aria-label="Search sellers" onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); }} disabled={busy} />
      {open && (
        <ul className="bp-list" role="listbox">
          {results.map((r) => (
            <li key={`${r.kind}${r.id}`}><button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(r)}>
              <strong>{r.name}</strong>{r.kind === 'form' && <span className="bp-lead">Lead</span>}
              {r.sub && <span className="muted small block">{r.kind === 'form' ? `${r.sub} · picking adds them as a seller` : r.sub}</span>}
            </button></li>
          ))}
          {!results.length && <li className="bp-none muted small">{q.trim() ? `No seller matches “${q.trim()}”.` : 'No sellers yet. Add one below.'}</li>}
          <li><button type="button" className="bp-new" onMouseDown={(e) => e.preventDefault()} onClick={() => setAdding({ name: q.trim(), phone: '' })}>+ Add {q.trim() ? `“${q.trim()}”` : 'someone'} as a new seller</button></li>
        </ul>
      )}
    </div>
  );
}
