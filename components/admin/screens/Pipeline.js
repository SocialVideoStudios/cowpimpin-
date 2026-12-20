'use client';
// The pipeline: one card per group of cattle, from the seller's first call to everyone paid.
// Drag a card to the next column (or tap "Next"). Steps that need a record (the seller, the listing,
// the sale, the load) ask for it, and cards move on their own when the work is recorded elsewhere.
import { useMemo, useState } from 'react';
import { useAdmin, findDuplicate, dealTotal, referralPayout } from '../store';
import { PageHead, Btn, Modal, RecordForm, Tabs, money, today, telHref, smsHref, ago, shortDate } from '../ui';
import { LEAD_FIELDS, loadFields, SHOOT_FIELDS } from '../forms';
import { HY_MANAGE } from '../shared';
import ListingPanel, { listingSale } from '../listing-panel';
import BuyerLeads, { MakeClient } from './Leads';
import { Deliveries } from './Deals';
import { useRouter, useSearchParams } from 'next/navigation';
import { sellerPayouts, PaySeller } from './Sellers';
import ActivityMap from '../activity-map';

export const STEPS = [
  { id: 'lead', label: 'Lead', group: 'Seller' },
  { id: 'contacted', label: 'Contacted', group: 'Seller' },
  { id: 'agreement', label: 'Agreement signed', group: 'Seller' },
  { id: 'photos', label: 'Photos taken', group: 'Seller' },
  { id: 'listed', label: 'Cattle listed', group: 'Selling' },
  { id: 'sold', label: 'Cattle sold', group: 'Selling' },
  { id: 'committed', label: 'Buyer committed', group: 'Selling' },
  { id: 'buyer_paid', label: 'Buyer paid', group: 'Selling' },
  { id: 'trucking', label: 'Trucking scheduled', group: 'Delivery' },
  { id: 'delivered', label: 'Cattle delivered', group: 'Delivery' },
  { id: 'seller_paid', label: 'Seller paid', group: 'Payouts' },
  { id: 'referrer_paid', label: 'Referrer paid', group: 'Payouts' },
  { id: 'done', label: 'Done', group: 'Done' },
];
const IDX = Object.fromEntries(STEPS.map((s, i) => [s.id, i]));
const HINT = {
  lead: 'Call them about their cattle.',
  contacted: 'Get the agreement signed.',
  agreement: 'Get photos and video.',
  photos: 'Post them in HerdYard.',
  listed: 'Find the buyer.',
  sold: 'Get the deposit or commitment.',
  committed: 'Collect payment.',
  buyer_paid: 'Book the trucker.',
  trucking: 'Haul them.',
  delivered: 'Pay the seller.',
  seller_paid: 'Pay the referrer, if any.',
  referrer_paid: 'Wrap it up.',
};

// Everything a card is tied to, and how far the records say it has gone.
export function cardInfo(c, data) {
  const lead = c.lead_id ? data.leads.find((x) => x.id === c.lead_id) : null;
  const listing = c.listing_id ? data.listings.find((x) => x.id === c.listing_id) : null;
  const sellerId = c.seller_id || listing?.seller_id || lead?.seller_id;
  const seller = sellerId ? data.sellers.find((x) => x.id === sellerId) : null;
  const sale = listing ? listingSale(listing, data) : null;
  const buyer = sale ? data.buyers.find((x) => x.id === sale.buyer_id) : null;
  const loads = sale ? data.loads.filter((x) => x.deal_id === sale.id) : [];
  const purchases = listing ? data.purchases.filter((p) => p.listing_id === listing.id) : [];
  const refs = data.referrals.filter((r) => (listing && r.listing_id === listing.id) || (sale && r.deal_id === sale.id) || (seller && r.seller_id === seller.id && !r.listing_id && r.status !== 'Paid'));
  let implied = 0; let why = '';
  const at = (i, w) => { if (i > implied) { implied = i; why = w; } };
  if (lead && ['Called', 'Won'].includes(lead.status)) at(1, 'the lead is marked contacted');
  if (listing) at(4, 'it is posted in HerdYard');
  if (sale || ['Sold', 'Pending'].includes(listing?.status)) at(5, 'the sale is recorded');
  if (sale && (sale.deposit_paid || ['Deposit', 'Paperwork', 'Shipped', 'Paid'].includes(sale.stage))) at(6, 'the buyer has committed');
  if (sale?.stage === 'Paid') at(7, 'the deal is marked paid');
  if (loads.length || sale?.stage === 'Shipped') at(8, 'a load is scheduled');
  if (loads.length && loads.every((x) => x.status === 'Delivered')) at(9, 'the load is delivered');
  if (purchases.length && purchases.every((p) => p.seller_paid)) at(10, 'the seller is marked paid');
  if (refs.length && refs.every((r) => r.status === 'Paid')) at(11, 'the referrer is marked paid');
  const idx = Math.max(IDX[c.stage] ?? 0, implied);
  return { lead, listing, seller, sale, buyer, loads, purchases, refs, implied, why, idx };
}

export default function Pipeline({ initialTab }) {
  const router = useRouter();
  const params = useSearchParams();
  const tab = initialTab || (['buyers', 'trucking'].includes(params.get('tab')) ? params.get('tab') : 'cattle');
  const pickTab = (t) => router.replace(t === 'cattle' ? '/admin/pipeline' : `/admin/pipeline?tab=${t}`);
  const [loadPreset, setLoadPreset] = useState(() => { const p = globalThis.__cpLoadPrefill || null; globalThis.__cpLoadPrefill = null; return p; });
  const { data, settings, create, update, say } = useAdmin();
  const [drag, setDrag] = useState(null);
  const [over, setOver] = useState(null);
  const [need, setNeed] = useState(null); // { type, card, to }
  const [open, setOpen] = useState(null); // card id
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState('');

  const cards = useMemo(() => {
    const cutoff = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
    return data.pipeline.map((c) => ({ c, info: cardInfo(c, data) }))
      .filter(({ c, info }) => !(info.lead?.status === 'Lost' && !info.listing))
      .filter(({ info }) => !(info.listing?.hy_removed && info.idx < 5))
      .filter(({ c, info }) => info.idx < 12 || !c.done_on || String(c.done_on).slice(0, 10) >= cutoff)
      .filter(({ info }) => !q || `${info.listing?.name || ''} ${info.lead?.name || ''} ${info.seller?.name || ''} ${info.buyer?.name || ''}`.toLowerCase().includes(q.toLowerCase()));
  }, [data, q]);

  async function move(c, to) {
    const info = cardInfo(c, data);
    if (to === info.idx || to < 0 || to >= STEPS.length) return;
    if (to < info.implied) { say(`It can't go back to "${STEPS[to].label}" because ${info.why}. Change that record first.`, true); return; }
    // Steps that need a record first.
    if (to >= 2 && info.lead && !info.seller) { setNeed({ type: 'client', card: c, to }); return; }
    if (to >= 4 && !info.listing) { setNeed({ type: 'listing', card: c, to }); return; }
    if (to >= 5 && !info.sale) { setNeed({ type: 'sale', card: c, to }); return; }
    const step = STEPS[to].id;
    if (step === 'trucking' && !info.loads.length) { setNeed({ type: 'load', card: c, to }); return; }
    if (step === 'seller_paid') {
      const row = sellerPayouts(data, settings).find((r) => r.listing?.id === info.listing?.id && !r.paid);
      if (row) { setNeed({ type: 'seller', card: c, to, row }); return; }
    }
    try {
      // Record what the move means, so the rest of the manager agrees with the board.
      if (step === 'contacted' && info.lead?.status === 'New') await update('leads', info.lead.id, { status: 'Called' });
      if (step === 'committed' && info.sale?.stage === 'Offer') await update('deals', info.sale.id, { stage: 'Deposit' });
      if (step === 'buyer_paid' && info.sale && info.sale.stage !== 'Paid') {
        await update('deals', info.sale.id, { stage: 'Paid', closed_on: info.sale.closed_on ? String(info.sale.closed_on).slice(0, 10) : today() });
        if (info.listing && info.listing.status !== 'Sold') await update('listings', info.listing.id, { status: 'Sold' });
      }
      if (step === 'delivered') for (const x of info.loads.filter((y) => y.status !== 'Delivered')) await update('loads', x.id, { status: 'Delivered' });
      let extra = '';
      if (step === 'referrer_paid') {
        const open2 = info.refs.filter((r) => r.status !== 'Paid');
        for (const r of open2) await update('referrals', r.id, { status: 'Paid', paid_on: today(), head: r.head || info.sale?.head || info.listing?.head || null });
        extra = open2.length ? ` Finder's fee marked paid: ${money(open2.reduce((a, r) => a + referralPayout({ ...r, head: r.head || info.sale?.head || info.listing?.head }), 0))}.` : ' No referrer on this one.';
      }
      await update('pipeline', c.id, { stage: step, done_on: step === 'done' ? today() : null });
      say(`Moved to ${STEPS[to].label}.${extra}`);
    } catch (e) { say(e.message, true); }
  }

  const byStep = STEPS.map(() => []);
  for (const x of cards) byStep[x.info.idx].push(x);
  const card = open ? data.pipeline.find((x) => x.id === open) : null;

  return (
    <>
      <PageHead title="Pipeline" sub={tab === 'buyers' ? 'New buyer inquiries, from first call to buyer. Drag a card along, or tap its buttons.' : tab === 'trucking' ? 'Loads going out: pickup, trucker, route. Text the trucker the details in one tap.' : "Every group of cattle, from the seller's first call to everyone paid. Drag a card along, or tap Next."}
        actions={<>
          {tab !== 'trucking' && <input type="search" className="search sm" placeholder="Search…" aria-label="Search the pipeline" value={q} onChange={(e) => setQ(e.target.value)} />}
          {tab === 'cattle' && <Btn onClick={() => setAdding(true)}>+ Add a seller lead</Btn>}
        </>} />
      <Tabs value={tab} onChange={pickTab} tabs={[
        { id: 'cattle', label: 'Cattle', count: data.leads.filter((l) => l.kind === 'Seller' && l.status === 'New').length ? `${data.leads.filter((l) => l.kind === 'Seller' && l.status === 'New').length} new` : '' },
        { id: 'buyers', label: 'Buyers', count: data.leads.filter((l) => (l.kind || 'Buyer') === 'Buyer' && l.status === 'New').length ? `${data.leads.filter((l) => (l.kind || 'Buyer') === 'Buyer' && l.status === 'New').length} new` : '' },
        { id: 'trucking', label: 'Trucking', count: data.loads.filter((x) => x.status !== 'Delivered').length ? `${data.loads.filter((x) => x.status !== 'Delivered').length} coming up` : '' },
      ]} />
      {tab === 'buyers' ? <BuyerLeads q={q} /> : tab === 'trucking' ? <Deliveries preset={loadPreset} onPresetUsed={() => setLoadPreset(null)} /> : <>

      <nav className="pl-jump" aria-label="Jump to a step">
        {STEPS.map((s, i) => (
          <button key={s.id} type="button" className={`pl-chip g-${s.group.toLowerCase()}${byStep[i].length ? ' has' : ''}`} onClick={() => document.getElementById(`pl-${s.id}`)?.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' })}>
            {s.label}<span>{byStep[i].length}</span>
          </button>
        ))}
      </nav>
      <div className="pl-scroll" role="region" aria-label="Pipeline board" tabIndex={0}>
        <div className="pl-board">
          {STEPS.map((s, i) => (
            <section key={s.id} id={`pl-${s.id}`} className={`pl-col g-${s.group.toLowerCase()}${over === i ? ' over' : ''}`}
              onDragOver={(e) => { if (drag) { e.preventDefault(); setOver(i); } }}
              onDragLeave={() => setOver((o) => (o === i ? null : o))}
              onDrop={(e) => { e.preventDefault(); setOver(null); const c = data.pipeline.find((x) => x.id === drag); setDrag(null); if (c) move(c, i); }}>
              <header className="pl-head"><span className="pl-group">{s.group}</span><span className="pl-title">{s.label}<span className="pl-n">{byStep[i].length}</span></span></header>
              <div className="pl-cards">
                {byStep[i].map(({ c, info }) => (
                  <article key={c.id} className={`pl-card${drag === c.id ? ' dragging' : ''}`} draggable
                    onDragStart={(e) => { setDrag(c.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(c.id)); }}
                    onDragEnd={() => { setDrag(null); setOver(null); }}>
                    <button type="button" className="pl-name" onClick={() => setOpen(c.id)}>
                      {info.listing?.name || `${info.lead?.name || info.seller?.name || 'Cattle'}${info.lead?.head ? ` · ${info.lead.head} hd` : ''}`}
                    </button>
                    <dl className="pl-who">
                      {(info.seller || info.lead) && <><dt>Seller</dt><dd>{info.seller?.name || info.lead?.name}</dd></>}
                      {info.buyer && <><dt>Buyer</dt><dd>{info.buyer.name}{info.sale?.price ? ` · ${money(dealTotal(info.sale))}` : ''}</dd></>}
                      {info.refs.length > 0 && <><dt>Referred</dt><dd>{[...new Set(info.refs.map((r) => data.referrers.find((p) => p.id === r.referrer_id)?.name).filter(Boolean))].join(', ')}</dd></>}
                    </dl>
                    {i < 12 && <div className="pl-foot">
                      <span className="pl-hint">{HINT[s.id]}</span>
                      <button type="button" className="pl-next" onClick={() => move(c, i + 1)} aria-label={`Move ${info.listing?.name || info.lead?.name || 'card'} to ${STEPS[i + 1].label}`}>{STEPS[i + 1].label} →</button>
                    </div>}
                  </article>
                ))}
                {!byStep[i].length && <div className="pl-empty">{i === 0 ? 'New seller leads land here.' : 'Drop here'}</div>}
              </div>
            </section>
          ))}
        </div>
      </div>

      </>}

      {need?.type === 'client' && (() => {
        const info = cardInfo(need.card, data);
        return <MakeClient lead={info.lead} dup={findDuplicate(data.sellers, info.lead)} onClose={() => setNeed(null)}
          onDone={async (id) => { await update('pipeline', need.card.id, { seller_id: id, stage: STEPS[Math.min(need.to, 3)].id }); }} />;
      })()}
      {need?.type === 'listing' && <LinkListing card={need.card} to={need.to} onClose={() => setNeed(null)} />}
      {need?.type === 'sale' && (() => {
        const info = cardInfo(need.card, data);
        return <ListingPanel listing={info.listing} startView="sell" onClose={() => setNeed(null)} />;
      })()}
      {need?.type === 'load' && (() => {
        const info = cardInfo(need.card, data);
        return (
          <Modal title="Schedule the load" onClose={() => setNeed(null)}>
            <RecordForm fields={loadFields(data.deals)} submitLabel="Schedule it" onCancel={() => setNeed(null)}
              initial={{ deal_id: String(info.sale.id), route_from: info.listing?.location || '', route_to: info.buyer?.town || '', head_loaded: info.sale.head || '', status: 'Scheduled' }}
              onSubmit={async (v) => {
                await create('loads', { ...v, deal_id: Number(v.deal_id) || info.sale.id });
                await update('pipeline', need.card.id, { stage: 'trucking' });
                say('Load scheduled. Text the trucker from Deals → Deliveries.'); setNeed(null);
              }} />
          </Modal>
        );
      })()}

      {need?.type === 'seller' && <PaySeller row={need.row} onClose={() => setNeed(null)} onPaid={() => update('pipeline', need.card.id, { stage: 'seller_paid' })} />}
      {card && <CardModal card={card} onClose={() => setOpen(null)} onMove={(to) => { setOpen(null); move(card, to); }} />}
      {adding && (
        <Modal title="Add a seller lead" onClose={() => setAdding(false)}>
          <RecordForm fields={LEAD_FIELDS.filter((f) => f.k !== 'kind')} initial={{ kind: 'Seller', referrer: 'None', source: 'Phone call', status: 'New' }}
            onCancel={() => setAdding(false)} submitLabel="Add to pipeline"
            onSubmit={async (v) => { await create('leads', { ...v, kind: 'Seller' }); say(`${v.name} added at Lead.`); setAdding(false); }} />
        </Modal>
      )}
    </>
  );

}

// "Cattle listed": tie the card to its HerdYard listing.
function LinkListing({ card, to, onClose }) {
  const { data, update, remove, say, syncHy } = useAdmin();
  const info = cardInfo(card, data);
  const cardOf = new Map(data.pipeline.filter((p) => p.listing_id).map((p) => [p.listing_id, p]));
  const options = data.listings.filter((l) => !l.hy_history && !l.hy_removed && l.status !== 'Sold' && !(cardOf.get(l.id)?.lead_id));
  const [pick, setPick] = useState('');
  async function save() {
    const l = data.listings.find((x) => String(x.id) === pick);
    if (!l) return;
    const other = cardOf.get(l.id);
    if (other && other.id !== card.id) await remove('pipeline', other.id);
    await update('pipeline', card.id, { listing_id: l.id, stage: STEPS[Math.min(to, 4)].id });
    if (info.seller && !l.seller_id) await update('listings', l.id, { seller_id: info.seller.id });
    say(`Linked to ${l.name}.`); onClose();
  }
  return (
    <Modal title="Which listing is it?" onClose={onClose}>
      <p className="muted small">Post the cattle in HerdYard first. Then pick the listing here so the sale, buyer and payouts tie back to {info.seller?.name || 'the seller'}.</p>
      <div className="field"><span className="field-l">HerdYard listing</span>
        <select value={pick} onChange={(e) => setPick(e.target.value)} className="sel">
          <option value="">Choose the listing…</option>
          {options.map((l) => <option key={l.id} value={l.id}>{l.name}{l.lot ? ` · Lot ${l.lot}` : ''}</option>)}
        </select>
        <small>Not there yet? <a href={HY_MANAGE} target="_blank" rel="noopener noreferrer">Post it in HerdYard ↗</a>, then <button type="button" className="linkbtn" onClick={() => syncHy(true)}>sync listings</button>.</small>
      </div>
      <div className="form-actions"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><Btn disabled={!pick} onClick={save}>Link listing</Btn></div>
    </Modal>
  );
}

// Tapping a card: who's on it, notes, and a stage picker.
function CardModal({ card, onClose, onMove }) {
  const { data, create, update, say } = useAdmin();
  const [shoot, setShoot] = useState(false);
  const info = cardInfo(card, data);
  const [notes, setNotes] = useState(card.notes || '');
  const [panel, setPanel] = useState(false);
  const [map, setMap] = useState(false);
  if (panel && info.listing) return <ListingPanel listing={info.listing} onClose={onClose} />;
  if (map && info.listing) return <ActivityMap listing={info.listing} onClose={() => setMap(false)} />;
  const person = info.lead || info.seller;
  const where = info.listing?.location || info.lead?.town || info.seller?.town || '';
  const booked = data.shoots.find((x) => x.status !== 'Done' && ((info.listing && x.listing_id === info.listing.id) || (!x.listing_id && person && String(x.place || '').startsWith(person.name))));
  if (shoot) return (
    <Modal title="Book the photo shoot" onClose={() => setShoot(false)}>
      <RecordForm fields={SHOOT_FIELDS(data.listings).filter((f) => f.k !== 'listing_id')} initial={{ who: 'Anna', status: 'Booked', place: person ? `${person.name} place${where ? `, ${where}` : ''}` : where }}
        onCancel={() => setShoot(false)} submitLabel="Book shoot"
        onSubmit={async (v) => { await create('shoots', { ...v, listing_id: info.listing?.id || null }); say('Shoot booked. It shows on the Listings page schedule.'); setShoot(false); }} />
    </Modal>
  );
  return (
    <Modal title={info.listing?.name || `${person?.name || 'Cattle'}`} onClose={onClose}>
      <div className="cm-body">
      <p className="muted small">Now at <strong>{STEPS[info.idx].label}</strong>{info.lead ? ` · lead from ${info.lead.source || 'the website'} ${ago(info.lead.created_at)}` : ''}</p>
      {info.lead && (info.lead.wants || info.lead.head) && <p className="small">{[info.lead.head ? `${info.lead.head} head` : '', info.lead.weight ? `~${info.lead.weight}` : '', info.lead.town, info.lead.wants].filter(Boolean).join(' · ')}</p>}
      {person?.phone && <div className="btn-row"><a className="btn btn-primary btn-sm" href={telHref(person.phone)}>Call {person.name.split(' ')[0]}</a><a className="btn btn-ghost btn-sm" href={smsHref(person.phone)}>Text</a></div>}
      {info.idx >= 2 && info.idx <= 4 && (booked
        ? <p className="small">📷 Photo shoot booked{booked.shoot_date ? ` for ${shortDate(booked.shoot_date)}` : ''}{booked.who ? ` with ${booked.who}` : ''}.</p>
        : <div><Btn small kind="ghost" onClick={() => setShoot(true)}>Book the photo shoot</Btn></div>)}
      {info.listing && <div className="btn-row"><Btn small kind="ghost" onClick={() => setPanel(true)}>Open the listing</Btn><Btn small kind="ghost" onClick={() => setMap(true)}>See activity map</Btn></div>}
      <div className="field"><span className="field-l">Move to</span>
        <select className="sel" value={info.idx} onChange={(e) => onMove(Number(e.target.value))}>
          {STEPS.map((s, i) => <option key={s.id} value={i} disabled={i < info.implied}>{s.label}</option>)}
        </select>
      </div>
      <div className="field"><span className="field-l">Notes</span>
        <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Agreement sent Tuesday. Photos Friday." />
      </div>
      <div className="form-actions"><button type="button" className="btn btn-ghost" onClick={onClose}>Close</button>
        <Btn onClick={async () => { await update('pipeline', card.id, { notes }); say('Saved.'); onClose(); }}>Save notes</Btn></div>
      </div>
    </Modal>
  );
}
