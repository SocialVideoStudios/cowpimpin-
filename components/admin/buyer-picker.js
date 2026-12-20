'use client';
// One search box for picking a buyer anywhere in the manager. It finds buyers AND leads
// (people who asked but were never made buyers), and can add someone new on the spot,
// so nobody has to leave a sale halfway through to set up the buyer first.
import { useMemo, useRef, useState } from 'react';
import { useAdmin, findDuplicate } from './store';

const digits = (p) => String(p || '').replace(/\D/g, '');

export default function BuyerPicker({ value, onChange, autoFocus, placeholder = 'Type a name or phone…' }) {
  const { data, create, update, say } = useAdmin();
  const current = data.buyers.find((b) => String(b.id) === String(value));
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(null); // { name, phone }
  const [busy, setBusy] = useState(false);
  const box = useRef(null);

  const results = useMemo(() => {
    const t = q.trim().toLowerCase(); const d = digits(q);
    const hit = (name, phone, town) => !t || String(name).toLowerCase().includes(t) || (d.length >= 3 && digits(phone).includes(d)) || String(town || '').toLowerCase().includes(t);
    const buyers = data.buyers.filter((b) => hit(b.name, b.phone, b.town)).sort((a, b) => a.name.localeCompare(b.name)).map((b) => ({ kind: 'buyer', id: b.id, name: b.name, sub: [b.town, b.phone].filter(Boolean).join(' · ') }));
    const leads = data.leads.filter((l) => l.kind !== 'Seller' && !l.buyer_id && l.status !== 'Lost' && hit(l.name, l.phone)).map((l) => ({ kind: 'lead', id: l.id, name: l.name, sub: ['Lead', l.phone, l.source].filter(Boolean).join(' · '), lead: l }));
    // People added to the call list who were never made buyers (one entry per name).
    const seen = new Set([...buyers, ...leads].map((r) => r.name.trim().toLowerCase()));
    const calls = [];
    for (const t2 of data.tasks) {
      const key = String(t2.person || '').trim().toLowerCase();
      if (t2.buyer_id || t2.seller_id || t2.kind === 'Seller' || !key || seen.has(key) || !hit(t2.person, t2.phone)) continue;
      seen.add(key);
      calls.push({ kind: 'call', id: t2.id, name: t2.person, sub: [t2.phone, 'On the call list'].filter(Boolean).join(' · '), task: t2 });
    }
    return [...buyers, ...leads, ...calls].slice(0, t ? 12 : 8);
  }, [q, data.buyers, data.leads, data.tasks]);

  async function pick(r) {
    setOpen(false); setQ('');
    if (r.kind === 'buyer') { onChange(r.id); return; }
    if (r.kind === 'call') {
      // Someone on the call list: make them a buyer and link their calls to them.
      setBusy(true);
      try {
        const t2 = r.task;
        const dup = findDuplicate(data.buyers, { name: t2.person, phone: t2.phone });
        const b = dup || await create('buyers', { name: t2.person, phone: t2.phone || null, referrer: 'None', pays: 'New', status: 'Active' });
        for (const x of data.tasks.filter((y) => !y.buyer_id && String(y.person || '').trim().toLowerCase() === t2.person.trim().toLowerCase())) await update('tasks', x.id, { buyer_id: b.id });
        say(dup ? `Picked ${b.name}.` : `${b.name} is now a buyer.`);
        onChange(b.id);
      } finally { setBusy(false); }
      return;
    }
    // A lead: make them a buyer (or link them to a buyer already on file) and use that.
    setBusy(true);
    try {
      const l = r.lead;
      const dup = findDuplicate(data.buyers, l);
      const b = dup || await create('buyers', { name: l.name, phone: l.phone, email: l.email, source: l.source, referrer: l.referrer || 'None', looking_for: l.wants, categories: l.categories || null, town: l.town || null, status: 'Active', pays: 'New' });
      await update('leads', l.id, { buyer_id: b.id, status: 'Won' });
      say(dup ? `Linked ${l.name}'s lead to ${b.name}.` : `${l.name} is now a buyer.`);
      onChange(b.id);
    } finally { setBusy(false); }
  }
  async function addNew(e) {
    e?.preventDefault();
    if (!adding?.name.trim()) return;
    const dup = findDuplicate(data.buyers, adding);
    if (dup) { onChange(dup.id); setAdding(null); setOpen(false); setQ(''); say(`${dup.name} was already a buyer. Picked them.`); return; }
    setBusy(true);
    try {
      const b = await create('buyers', { name: adding.name.trim(), phone: adding.phone || null, referrer: 'None', pays: 'New', status: 'Active' });
      say(`${b.name} added as a buyer. Fill in their wish list later from their page.`);
      onChange(b.id); setAdding(null);
    } finally { setBusy(false); }
  }

  if (adding) {
    return (
      <div className="bp-add">
        <input autoFocus value={adding.name} onChange={(e) => setAdding({ ...adding, name: e.target.value })} placeholder="Name" aria-label="New buyer name" />
        <input value={adding.phone} onChange={(e) => setAdding({ ...adding, phone: e.target.value })} placeholder="Phone (optional)" inputMode="tel" aria-label="New buyer phone" />
        <div className="bp-add-acts">
          <button type="button" className="btn btn-primary btn-sm" disabled={busy || !adding.name.trim()} onClick={addNew}>{busy ? 'Adding…' : 'Add buyer'}</button>
          <button type="button" className="linkbtn" onClick={() => setAdding(null)}>Cancel</button>
        </div>
      </div>
    );
  }

  if (current && !open) {
    return (
      <div className="bp-picked">
        <span><strong>{current.name}</strong>{current.town || current.phone ? <span className="muted small"> · {[current.town, current.phone].filter(Boolean).join(' · ')}</span> : null}</span>
        <button type="button" className="linkbtn" onClick={() => setOpen(true)}>Change</button>
      </div>
    );
  }

  return (
    <div className="bp" ref={box} onBlur={(e) => { if (!box.current?.contains(e.relatedTarget)) setTimeout(() => setOpen(false), 120); }}>
      <input type="search" value={q} autoFocus={autoFocus || (current && open)} placeholder={placeholder} aria-label="Search buyers and leads"
        onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); }} disabled={busy} />
      {open && (
        <ul className="bp-list" role="listbox">
          {results.map((r) => (
            <li key={`${r.kind}${r.id}`}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(r)}>
                <strong>{r.name}</strong>{r.kind === 'lead' && <span className="bp-lead">Lead</span>}{r.kind === 'call' && <span className="bp-lead">Call list</span>}
                {r.sub && <span className="muted small block">{r.kind === 'lead' ? `${r.sub.replace(/^Lead · ?/, '')} · picking makes them a buyer` : r.kind === 'call' ? `${r.sub.replace(/ ?·? ?On the call list$/, '')}${r.task.phone ? ' · ' : ''}picking makes them a buyer` : r.sub}</span>}
              </button>
            </li>
          ))}
          {!results.length && <li className="bp-none muted small">{q.trim() ? `Nobody matches “${q.trim()}”.` : 'No buyers yet. Add one below.'}</li>}
          <li>
            <button type="button" className="bp-new" onMouseDown={(e) => e.preventDefault()} onClick={() => setAdding({ name: q.trim(), phone: /^\+?[\d\s().-]{7,}$/.test(q.trim()) ? q.trim() : '' })}>
              + Add {q.trim() && !/^\+?[\d\s().-]{7,}$/.test(q.trim()) ? `“${q.trim()}”` : 'someone'} as a new buyer
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}
