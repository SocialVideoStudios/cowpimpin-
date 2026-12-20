'use client';
import { useState } from 'react';
import { useAdmin, byId, dealTotal } from '../store';
import { PageHead, Card, Table, TwoLine, Badge, Btn, Empty, Modal, RecordForm, Chips, ago, shortDate, telHref, money } from '../ui';
import { StatusPicker, copyListingLink, HY_MANAGE } from '../shared';
import ListingPanel, { listingSale } from '../listing-panel';
import { SHOOT_FIELDS } from '../forms';

export default function Listings() {
  const { data, update, create, say, go, hy, syncHy } = useAdmin();
  const [filter, setFilter] = useState('All');
  const [q, setQ] = useState('');
  const [editor, setEditor] = useState(null); // { listing } | { prefill, submission } | {}
  const [shootFor, setShootFor] = useState(null);


  const L = data.listings;
  const shootsBy = {};
  for (const s of data.shoots) if (s.listing_id && s.status !== 'Done') shootsBy[s.listing_id] = s;
  const shown = L.filter((l) => {
    if (filter === 'Registered') return /regist|sire/i.test(`${l.category} ${l.reg_no || ''}`);
    return (filter === 'All' || l.status === filter) && (!q || `${l.name} ${l.details || ''} ${l.category || ''} ${l.lot || ''}`.toLowerCase().includes(q.toLowerCase()));
  });
  const subs = data.submissions.filter((s) => s.status === 'New');
  const listingsById = byId(L);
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
    if (l.status === 'Sold') return <Badge kind="rust">Who bought it?</Badge>;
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
      <PageHead title="Listings" sub="Clay's HerdYard listings, with everything the team tracks on them. Add or change a listing in HerdYard and it updates here."
        actions={<>
          <a className="btn btn-ghost" href={HY_MANAGE} target="_blank" rel="noopener noreferrer">Open HerdYard ↗</a>
          <Btn onClick={() => syncHy(true)} disabled={hy.busy}>{hy.busy ? 'Syncing…' : '↻ Sync now'}</Btn>
        </>} />
      <p className="sync-line">{hy.error ? `Couldn't reach HerdYard: ${hy.error}` : hy.last ? `Last synced with HerdYard ${ago(hy.last)}${typeof hy.total === 'number' ? ` · ${hy.total} listing${hy.total === 1 ? '' : 's'} in the store` : ''}.` : hy.busy ? 'Syncing with HerdYard…' : ''}</p>

      <Card pad={false} title="All listings" right={<>
        <input type="search" className="search sm" placeholder="Search…" aria-label="Search listings" value={q} onChange={(e) => setQ(e.target.value)} />
        <Chips options={[{ id: 'All', label: `All ${L.length}` }, 'Available', 'Pending', 'Sold', 'Registered']} value={filter} onChange={setFilter} />
      </>}>
        <Table minWidth={860} rows={shown} onRow={(l) => setEditor({ listing: l })}
          empty={<Empty title={L.length ? 'Nothing matches.' : 'No listings yet.'} action={!L.length && <Btn onClick={() => syncHy(true)}>Sync HerdYard listings</Btn>}>{L.length ? 'Try another filter or search.' : 'Add a group in HerdYard and it shows up here.'}</Empty>}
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
      </Card>

      <section className="two-col">
        <Card title="Seller submissions" right={subs.length ? <Badge kind="rust">{subs.length} new</Badge> : null}>
          <p className="muted small">Sent in from the seller form on the website (/sell).</p>
          {subs.length ? (
            <ul className="list flush">
              {subs.map((s) => (
                <li key={s.id} className="list-item">
                  <div className="li-top"><strong>{[s.head ? `${s.head}` : '', s.kind].filter(Boolean).join(' ') || 'Cattle'}{s.weight ? `, ~${s.weight}` : ''}</strong><span className="muted small">{ago(s.created_at)}</span></div>
                  <span className="muted small">{s.name}{s.location ? ` · ${s.location}` : ''}{s.notes ? ` · ${s.notes}` : ''}</span>
                  <div className="li-acts">
                    <Btn small onClick={async () => { await update('submissions', s.id, { status: 'Listed' }); say('Marked listed. Add the group in HerdYard and it shows up here.'); }}>Mark listed</Btn>
                    <a className="btn btn-ghost btn-sm" href={HY_MANAGE} target="_blank" rel="noopener noreferrer">List in HerdYard ↗</a>
                    {s.phone && <a className="btn btn-ghost btn-sm" href={telHref(s.phone)}>Call seller</a>}
                    <button type="button" className="linkbtn muted-link" onClick={async () => { await update('submissions', s.id, { status: 'Passed' }); say('Marked as passed.'); }}>Pass</button>
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className="muted">No new submissions. Share the seller form link from the Sellers page.</p>}
        </Card>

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
                    <span className="grow-1"><strong>{l ? l.name : 'Listing'}</strong><span className="muted small block">{[s.who, s.shoot_time, s.place].filter(Boolean).join(' · ') || 'Pick a day'}</span></span>
                    <Badge kind={s.status === 'Booked' ? 'blue' : 'amber'}>{s.status}</Badge>
                    <button type="button" className="linkbtn" onClick={async () => { await update('shoots', s.id, { status: 'Done' }); say('Shoot marked done. Add the photo count on the listing.'); }}>Done</button>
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
        <Modal title="Book a shoot" onClose={() => setShootFor(null)}>
          <RecordForm fields={SHOOT_FIELDS(L)} initial={{ who: 'Anna', status: 'Booked' }} onCancel={() => setShootFor(null)} submitLabel="Book shoot"
            onSubmit={async (v) => { await create('shoots', v); say('Shoot booked.'); setShootFor(null); }} />
        </Modal>
      )}
    </>
  );
}
