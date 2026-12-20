'use client';
import { useEffect, useState } from 'react';
import { useAdmin, byId } from '../store';
import { PageHead, Card, Table, TwoLine, Badge, Btn, Empty, Modal, RecordForm, Chips, ago, shortDate, telHref } from '../ui';
import { StatusPicker, ListingEditor, copyListingLink } from '../shared';
import { SHOOT_FIELDS } from '../forms';

const COPY = ['name', 'category', 'breed', 'price', 'price_unit', 'bred_to', 'calving', 'details', 'age', 'location', 'reg_assoc', 'notes', 'avg_weight'];

export default function Listings() {
  const { data, update, create, say, go } = useAdmin();
  const [filter, setFilter] = useState('All');
  const [q, setQ] = useState('');
  const [editor, setEditor] = useState(null); // { listing } | { prefill, submission } | {}
  const [shootFor, setShootFor] = useState(null);

  useEffect(() => {
    if (new URLSearchParams(location.search).get('add')) { setEditor({}); history.replaceState(null, '', '/admin/listings'); }
  }, []);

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

  function photosCell(l) {
    const s = shootsBy[l.id];
    if (s) return <Badge kind="amber">Shoot {shortDate(s.shoot_date)}</Badge>;
    if (!l.photos && !l.videos) return <Badge kind="rust">No photos yet</Badge>;
    return <Badge>{[l.photos ? `${l.photos} photos` : '', l.videos ? `${l.videos} video${l.videos > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ')}</Badge>;
  }

  return (
    <>
      <PageHead title="Listings" sub="Everything for sale, plus what is coming in from sellers and Anna's shoots."
        actions={<>
          <Btn kind="ghost" onClick={() => go('/admin/tools?tab=import')}>Import sale catalog</Btn>
          <Btn onClick={() => setEditor({})}>+ Add a listing</Btn>
        </>} />

      <Card pad={false} title="All listings" right={<>
        <input type="search" className="search sm" placeholder="Search…" aria-label="Search listings" value={q} onChange={(e) => setQ(e.target.value)} />
        <Chips options={[{ id: 'All', label: `All ${L.length}` }, 'Available', 'Pending', 'Sold', 'Registered']} value={filter} onChange={setFilter} />
      </>}>
        <Table minWidth={860} rows={shown} onRow={(l) => setEditor({ listing: l })}
          empty={<Empty title={L.length ? 'Nothing matches.' : 'No listings yet.'} action={!L.length && <Btn onClick={() => setEditor({})}>+ Add the first listing</Btn>} />}
          cols={[
            { key: 'name', label: 'Group', w: '30%', render: (l) => <TwoLine main={l.name} sub={[l.category, l.lot ? `Lot ${l.lot}` : '', l.details].filter(Boolean).join(' · ')} /> },
            { key: 'head', label: 'Head', w: '7%' },
            { key: 'price', label: 'Price', w: '14%', render: (l) => (l.price ? `${l.price}${l.price_unit ? ` ${l.price_unit}` : ''}` : '—') },
            { key: 'status', label: 'Status', w: '16%', render: (l) => <StatusPicker listing={l} /> },
            { key: 'photos', label: 'Photos', w: '16%', render: photosCell },
            { key: 'act', label: 'Actions', w: '17%', render: (l) => (
              <span className="acts">
                <button type="button" className="linkbtn" onClick={() => copyListingLink(l, say)}>Copy link</button>
                <button type="button" className="linkbtn" onClick={() => setEditor({ prefill: Object.fromEntries(COPY.map((k) => [k, l[k]])) })}>Duplicate</button>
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
                    <Btn small onClick={() => setEditor({ prefill: { name: `${s.kind || 'Cattle'}${s.head ? ` · ${s.head} hd` : ''}`, category: '', head: s.head, location: s.location, notes: s.notes }, submission: s })}>Review &amp; list</Btn>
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
        <ListingEditor listing={editor.listing} prefill={editor.prefill} onClose={() => setEditor(null)}
          onSaved={async (row) => { if (editor.submission && row) await update('submissions', editor.submission.id, { status: 'Listed', listing_id: row.id }); }} />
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
