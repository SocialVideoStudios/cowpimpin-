'use client';
import { useState } from 'react';
import { useAdmin, byId, dealTotal, listingOrder } from '../store';
import { PageHead, Card, Table, TwoLine, Badge, Btn, Empty, Modal, RecordForm, Chips, ago, shortDate, telHref, money, ask } from '../ui';
import { StatusPicker, copyListingLink, HY_MANAGE } from '../shared';
import ListingPanel, { listingSale } from '../listing-panel';
import { SHOOT_FIELDS } from '../forms';

export default function Listings() {
  const { data, update, create, remove, say, go, hy, syncHy } = useAdmin();
  const [filter, setFilter] = useState('All');
  const [q, setQ] = useState('');
  const [closed, setClosed] = useState({}); // months the user folded or unfolded
  const [editor, setEditor] = useState(null); // { listing } | { prefill, submission } | {}
  const [shootFor, setShootFor] = useState(null);


  const L = [...data.listings].sort(listingOrder);
  const shootsBy = {};
  for (const s of data.shoots) if (s.listing_id && s.status !== 'Done') shootsBy[s.listing_id] = s;
  const shown = L.filter((l) => {
    if (filter === 'Registered') return /regist|sire/i.test(`${l.category} ${l.reg_no || ''}`);
    return (filter === 'All' || l.status === filter) && (!q || `${l.name} ${l.details || ''} ${l.category || ''} ${l.lot || ''}`.toLowerCase().includes(q.toLowerCase()));
  });
  const listingsById = byId(L);
  // Group by the year and month each one was listed, newest first. This month and last stay open.
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const now = new Date(); const recentKeys = new Set([0, 1].map((k) => { const d = new Date(now.getFullYear(), now.getMonth() - k, 1); return `${d.getFullYear()}-${d.getMonth()}`; }));
  function byYear(rows) {
    const years = new Map();
    for (const l of rows) {
      const d = new Date(`${String(l.listed_on || l.created_at).slice(0, 10)}T12:00:00`);
      const y = d.getFullYear(); const mo = d.getMonth(); const key = `${y}-${mo}`;
      if (!years.has(y)) years.set(y, new Map());
      const months = years.get(y);
      if (!months.has(key)) months.set(key, { key, mo, label: MONTHS[mo], recent: recentKeys.has(key), rows: [] });
      months.get(key).rows.push(l);
    }
    return [...years.entries()].sort((a, b) => b[0] - a[0]).map(([year, months]) => {
      const ms = [...months.values()].sort((a, b) => b.mo - a.mo).map((m) => {
        const sales = m.rows.map((l) => listingSale(l, data)).filter(Boolean);
        return { ...m, sold: m.rows.filter((l) => l.status === 'Sold').length, available: m.rows.filter((l) => l.status === 'Available').length, total: sales.reduce((a, d) => a + (dealTotal(d) || 0), 0) };
      });
      return { year, months: ms, count: ms.reduce((a, m) => a + m.rows.length, 0), sold: ms.reduce((a, m) => a + m.sold, 0), total: ms.reduce((a, m) => a + m.total, 0) };
    });
  }
  const shoots = data.shoots.filter((s) => s.status !== 'Done');

  const buyersById = byId(data.buyers);
  function buyersCell(l) {
    const sale = listingSale(l, data);
    if (sale) {
      const t = dealTotal(sale); const who = buyersById.get(sale.buyer_id)?.name;
      return sale.stage === 'Paid'
        ? <TwoLine main={who ? `Sold to ${who}` : 'Sold (buyer not set)'} sub={t ? money(t) : null} />
        : <TwoLine main={who ? `Deal with ${who}` : 'Deal started'} sub={[sale.stage, t ? money(t) : ''].filter(Boolean).join(' · ')} />;
    }
    if (l.status === 'Sold') return l.hy_history ? <span className="muted small">Sold earlier on HerdYard</span> : <Badge kind="rust">Who bought it?</Badge>;
    if (l.hold_buyer_id) return <Badge kind="amber">Held for {buyersById.get(l.hold_buyer_id)?.name?.split(' ')[0] || 'a buyer'}</Badge>;
    const sends = data.sends.filter((x) => x.listing_id === l.id);
    if (!sends.length) return <span className="muted small">Not sent yet</span>;
    const hot = sends.filter((x) => x.interest === 'Interested' || x.interest === 'Wants a price').length;
    return <TwoLine main={`Sent to ${sends.length}`} sub={hot ? `${hot} interested` : 'no answers yet'} />;
  }

  function photosCell(l) {
    const s = shootsBy[l.id];
    if (s) return <Badge kind="amber">Shoot {shortDate(s.shoot_date)}</Badge>;
    if (!l.photos && !l.videos) return <Badge kind="rust">No photos yet</Badge>;
    return <Badge>{[l.photos ? `${l.photos} photo${l.photos === 1 ? '' : 's'}` : '', l.videos ? `${l.videos} video${l.videos > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ')}</Badge>;
  }

  return (
    <>
      <PageHead title="Listings" sub="Clay's HerdYard listings. Add or change them in HerdYard."
        actions={<>
          <a className="btn btn-ghost" href={HY_MANAGE} target="_blank" rel="noopener noreferrer">Open HerdYard ↗</a>
          <Btn onClick={() => syncHy(true)} disabled={hy.busy}>{hy.busy ? 'Syncing…' : '↻ Sync now'}</Btn>
        </>} />
      <p className={`sync-line${hy.error ? " err" : ""}`}>{hy.error ? `Couldn't reach HerdYard: ${hy.error}` : hy.last ? `Last synced with HerdYard ${ago(hy.last)}${typeof hy.total === 'number' ? ` · ${hy.total} listing${hy.total === 1 ? '' : 's'} in the store` : ''}.` : hy.busy ? 'Syncing with HerdYard…' : ''}</p>

      <div className="list-bar">
        <input type="search" className="search sm" placeholder="Search…" aria-label="Search listings" value={q} onChange={(e) => setQ(e.target.value)} />
        <Chips options={[{ id: 'All', label: `All ${L.length}` }, 'Available', 'Pending', 'Sold', 'Registered']} value={filter} onChange={setFilter} />
      </div>

      {!shown.length ? (
        <Card><Empty title={L.length ? 'Nothing matches.' : 'No listings yet.'} action={!L.length && <Btn onClick={() => syncHy(true)}>Sync HerdYard listings</Btn>}>{L.length ? 'Try another filter or search.' : 'Add a group in HerdYard and it shows up here.'}</Empty></Card>
      ) : byYear(shown).map((y) => (
        <section key={y.year} className="yr">
          <h2 className="yr-h">{y.year}<span>{y.count} listing{y.count === 1 ? '' : 's'} · {y.sold} sold{y.total ? ` · ${money(y.total)} in sales` : ''}</span></h2>
          {y.months.map((m) => {
            const isOpen = closed[m.key] !== undefined ? !closed[m.key] : (q || filter !== 'All' || m.recent);
            return (
              <Card key={m.key} pad={false} className="mo-card">
                <button type="button" className="mo-head" aria-expanded={isOpen} onClick={() => setClosed((c) => ({ ...c, [m.key]: isOpen }))}>
                  <span className="mo-name">{m.label}</span>
                  <span className="mo-sum">{m.rows.length} listing{m.rows.length === 1 ? '' : 's'}{m.available ? ` · ${m.available} for sale` : ''}{m.sold ? ` · ${m.sold} sold` : ''}{m.total ? ` · ${money(m.total)}` : ''}</span>
                  <svg className="mo-chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
                </button>
                {isOpen && (
                  <Table minWidth={860} rows={m.rows} onRow={(l) => setEditor({ listing: l })}
          cols={[
            { key: 'name', label: 'Group', w: '34%', render: (l) => (
              <span className="thumb-row">
                {l.image ? <img src={l.image} alt="" className="thumb" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} /> : <span className="thumb" aria-hidden="true" />}
                <TwoLine main={<>{l.name}{l.hy_removed ? <> <Badge kind="rust">Off HerdYard</Badge></> : null}</>} sub={[l.category, l.lot ? `Lot ${l.lot}` : '', l.breed].filter(Boolean).join(' · ')} />
              </span>
            ) },
            { key: 'head', label: 'Head', w: '7%' },
            { key: 'price', label: 'Price', w: '14%', render: (l) => (l.price ? `${l.price}${l.price_unit ? ` ${l.price_unit}` : ''}` : '—') },
            { key: 'status', label: 'Status', w: '16%', render: (l) => <StatusPicker listing={l} /> },
            { key: 'buyers', label: 'Buyers', w: '17%', render: buyersCell },
            { key: 'act', label: 'Actions', w: '13%', render: (l) => (
              <span className="acts">
                <button type="button" className="linkbtn" onClick={(e) => { e.stopPropagation(); copyListingLink(l, say); }}>Copy link</button>
                {l.herdyard_url && <a className="linkbtn" href={l.herdyard_url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>View ↗</a>}
              </span>
            ) },
          ]} />
                )}
              </Card>
            );
          })}
        </section>
      ))}

      <section>
        <Card title="Shoot schedule" right={<button type="button" className="linkbtn" onClick={() => setShootFor({})}>+ Book</button>}>
          <p className="muted small">Anna's photo and video days.</p>
          {shoots.length ? (
            <ul className="list flush">
              {shoots.map((s) => {
                const l = listingsById.get(s.listing_id);
                const d = s.shoot_date ? new Date(`${String(s.shoot_date).slice(0, 10)}T12:00:00`) : null;
                return (
                  <li key={s.id} className="list-item row-item">
                    <span className="daybox">{d ? <>{d.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase()}<br />{d.getDate()}</> : 'TBD'}</span>
                    <span className="grow-1"><strong>{l ? l.name : `Photo shoot${s.place ? `: ${s.place}` : ''}`}</strong><span className="muted small block">{[s.who, s.shoot_time, s.place].filter(Boolean).join(' · ') || 'Pick a day'}</span></span>
                    <Badge kind={s.status === 'Booked' ? 'blue' : 'amber'}>{s.status}</Badge>
                    {s.status !== 'Done' && <button type="button" className="linkbtn" onClick={async () => { await update('shoots', s.id, { status: 'Done' }); say('Shoot marked done. Add the photo count on the listing.'); }}>Done</button>}
                    <button type="button" className="linkbtn" onClick={() => setShootFor({ shoot: s })}>Edit</button>
                  </li>
                );
              })}
            </ul>
          ) : <p className="muted">No shoots booked.</p>}
        </Card>
      </section>

      {editor && (
        <ListingPanel listing={editor.listing} onClose={() => setEditor(null)} />
      )}
      {shootFor && (
        <Modal title={shootFor.shoot ? 'Edit the shoot' : 'Book a shoot'} onClose={() => setShootFor(null)}>
          <RecordForm fields={SHOOT_FIELDS(L)} initial={shootFor.shoot ? { ...shootFor.shoot, shoot_date: shootFor.shoot.shoot_date ? String(shootFor.shoot.shoot_date).slice(0, 10) : '' } : { who: 'Anna', status: 'Booked' }} onCancel={() => setShootFor(null)} submitLabel={shootFor.shoot ? 'Save' : 'Book shoot'}
            danger={shootFor.shoot ? <Btn kind="danger" onClick={async () => { if (await ask('Delete this shoot?')) { await remove('shoots', shootFor.shoot.id); say('Shoot deleted.'); setShootFor(null); } }}>Delete</Btn> : null}
            onSubmit={async (v) => { if (shootFor.shoot) { await update('shoots', shootFor.shoot.id, v); say('Shoot saved.'); } else { await create('shoots', v); say('Shoot booked.'); } setShootFor(null); }} />
        </Modal>
      )}
    </>
  );
}
