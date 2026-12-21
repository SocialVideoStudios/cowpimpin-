'use client';
import { useEffect, useState } from 'react';
import { useAdmin, byId, dealTotal, referralFee, dealProfit } from '../store';
import { PageHead, Tabs, Card, Table, TwoLine, Badge, Btn, Empty, Modal, RecordForm, Field, money, shortDate, today, smsHref, downloadCsv, ask } from '../ui';
import { HY_MANAGE } from '../shared';
import { dealFields, loadFields } from '../forms';

// A deal that has shipped or been paid, on a HerdYard listing HerdYard still shows for sale.
export const needsHySold = (d, listings) => {
  if (!['Shipped', 'Paid'].includes(d.stage) || !d.listing_id) return null;
  const l = listings.get(d.listing_id);
  return l && l.hy_id && !l.hy_sold && !l.hy_removed ? l : null;
};


export default function Deals() {
  const { data } = useAdmin();
  const initial = typeof window !== 'undefined' ? new URLSearchParams(location.search).get('tab') : null;
  const [tab, setTab] = useState(initial === 'deliveries' ? 'deliveries' : 'board');
  const [edit, setEdit] = useState(null);
  const [loadFor, setLoadFor] = useState(null); // a pre-filled load to schedule
  const upcoming = data.loads.filter((l) => l.status !== 'Delivered').length;
  return (
    <>
      <PageHead title="Deals" sub="Every sale: who bought, for how much, and where it stands. Move them along on the Pipeline." actions={<>
        <Btn kind="ghost" disabled={!data.deals.length} onClick={() => exportDeals(data)}>Export</Btn>
        <Btn onClick={() => setEdit({})}>+ Start a deal</Btn>
      </>} />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'board', label: 'Sales' }, { id: 'deliveries', label: 'Deliveries', count: upcoming ? `${upcoming} coming up` : '' }]} />
      {tab === 'board' ? <Board onOpen={setEdit} /> : <Deliveries preset={loadFor} onPresetUsed={() => setLoadFor(null)} />}
      {edit && <DealEditor deal={edit.id ? edit : null} onClose={() => setEdit(null)}
        onScheduleLoad={(prefill) => { setEdit(null); setLoadFor(prefill); setTab('deliveries'); }} />}
    </>
  );
}

function Board({ onOpen }) {
  const { data, go } = useAdmin();
  const buyers = byId(data.buyers);
  const listings = byId(data.listings);
  const [show, setShow] = useState(data.deals.some((d) => d.stage !== 'Paid') ? 'Open' : 'All');
  const rows = data.deals.filter((d) => show === 'All' || (show === 'Open' ? d.stage !== 'Paid' : d.stage === 'Paid'));
  if (!data.deals.length) return <Card><Empty title="No deals yet." action={<Btn onClick={() => onOpen({})}>+ Start a deal</Btn>}>Record a sale from a listing (Cattle sold on the Pipeline) or start one here.</Empty></Card>;
  return (
    <Card pad={false} title="Sales" right={<div className="chips">{['Open', 'Paid', 'All'].map((k) => <button key={k} type="button" className={`chip${show === k ? ' on' : ''}`} aria-pressed={show === k} onClick={() => setShow(k)}>{k === 'Open' ? 'Not paid yet' : k}</button>)}</div>}>
      <Table minWidth={820} rows={rows} onRow={(d) => onOpen(d)}
        empty={<Empty title={show === 'Open' ? 'Every sale is paid.' : 'Nothing here.'}>{show === 'Open' ? 'Nice. Paid deals are under Paid.' : 'Try another filter.'}</Empty>}
        cols={[
          { key: 'title', label: 'Deal', w: '30%', render: (d) => <TwoLine main={d.title} sub={listings.get(d.listing_id)?.lot ? `Lot ${listings.get(d.listing_id).lot}` : ''} /> },
          { key: 'buyer', label: 'Buyer', w: '18%', render: (d) => buyers.get(d.buyer_id)?.name || <span className="muted small">Not set</span> },
          { key: 'head', label: 'Head', w: '8%', render: (d) => d.head || '—' },
          { key: 'total', label: 'Total', w: '14%', render: (d) => (d.price ? money(dealTotal(d)) : <span className="muted small">No price yet</span>) },
          { key: 'stage', label: 'Stage', w: '16%', render: (d) => <><Badge kind={d.stage === 'Paid' ? 'green' : d.stage === 'Offer' ? 'gray' : 'amber'}>{d.stage === 'Paid' ? 'Buyer paid' : d.stage === 'Offer' ? 'Offer' : d.stage === 'Deposit' ? (d.deposit_paid ? 'Deposit in' : 'Deposit due') : d.stage}</Badge>{needsHySold(d, listings) && <span className="muted small block">Still for sale on HerdYard</span>}</> },
          { key: 'when', label: 'Date', w: '14%', render: (d) => shortDate(d.closed_on || d.created_at) },
        ]} />
      <div className="card-foot"><button type="button" className="linkbtn" onClick={() => go('/admin/pipeline')}>See where each one stands on the Pipeline →</button></div>
    </Card>
  );
}

export function DealEditor({ deal, onClose, onScheduleLoad }) {
  const { data, settings, create, update, remove, say } = useAdmin();
  const [stage, setStage] = useState(deal?.stage || 'Offer');
  const checklist = settings.paperwork_checklist || [];
  const [papers, setPapers] = useState(() => {
    const have = Array.isArray(deal?.papers) ? deal.papers : [];
    const names = new Set(have.map((p) => p.name));
    return [...have, ...checklist.filter((n) => !names.has(n)).map((n) => ({ name: n, done: false }))];
  });
  const [draft, setDraft] = useState(deal || {});
  const total = dealTotal(draft);
  const fee = referralFee(draft);

  const listingsById = byId(data.listings);
  async function save(v) {
    const body = { ...v, papers };
    if (!body.closed_on && body.stage !== 'Offer') body.closed_on = today();
    if (deal) await update('deals', deal.id, body); else await create('deals', body);
    // Keep the listing in step with the deal.
    const l = body.listing_id ? listingsById.get(Number(body.listing_id)) : null;
    let msg = 'Deal saved.';
    if (l && ['Shipped', 'Paid'].includes(body.stage) && l.status !== 'Sold') {
      await update('listings', l.id, { status: 'Sold', sold_date: body.closed_on || today(), still_posted: true });
      msg = l.hy_id && !l.hy_sold ? 'Deal saved. Now mark the listing sold in HerdYard.' : 'Deal saved. Listing marked sold.';
    } else if (l && l.status === 'Available') {
      await update('listings', l.id, { status: 'Pending' });
      msg = 'Deal saved. Listing set to Pending.';
    }
    const buyer = body.buyer_id ? data.buyers.find((x) => x.id === Number(body.buyer_id)) : null;
    if (buyer && buyer.buyer_type === 'One-time' && body.stage === 'Paid' && buyer.status !== 'Done') await update('buyers', buyer.id, { status: 'Done' });
    say(msg);
    onClose();
  }
  const hyLeft = deal ? needsHySold({ ...deal, stage }, listingsById) : null;
  const fields = dealFields(data.listings, data.buyers, data.referrers);
  return (
    <Modal title={deal ? deal.title : 'Start a deal'} onClose={onClose} wide>
      <div className="deal-sum">
        <div><span className="muted small">Sale total</span><strong>{total ? money(total) : '—'}</strong></div>
        <div><span className="muted small">Balance after deposit</span><strong>{total ? money(total - (Number(draft.deposit) || 0)) : '—'}</strong></div>
        <div><span className="muted small">Finder's fee</span><strong>{fee ? `${draft.head} × $50 = ${money(fee)}` : 'None'}</strong></div>
        <div><span className="muted small">Clay made</span><strong>{(() => { const p = dealProfit({ ...draft, id: deal?.id }, data); return p === null ? <span className="muted small">add commission or purchase</span> : money(p); })()}</strong></div>
      </div>
      {hyLeft && (
        <div className="alert">
          <span><strong>{hyLeft.name} is still for sale on HerdYard.</strong> Mark it sold there so buyers stop asking.</span>
          <a className="linkbtn" href={HY_MANAGE} target="_blank" rel="noopener noreferrer">Open HerdYard ↗</a>
        </div>
      )}
      <FormWatcher fields={fields} initial={deal || { stage: 'Offer', priced_by: 'Per head', referrer: 'None' }}
        adjust={(k, n, p) => {
          // Picking the buyer fills in who referred them, so the finder's fee isn't missed.
          if (k === 'buyer_id' && (!p.referrer || p.referrer === 'None' || p.referrer === p._autoRef)) {
            const b = data.buyers.find((x) => String(x.id) === String(n.buyer_id));
            const r = b?.referrer && b.referrer !== 'None' ? b.referrer : 'None';
            n = { ...n, referrer: r, _autoRef: r };
          }
          // Name the deal "<cattle> to <buyer>" until someone types their own name.
          if ((k === 'buyer_id' || k === 'listing_id') && (!p.title || p.title === p._autoTitle)) {
            const l = data.listings.find((x) => String(x.id) === String(n.listing_id));
            const b = data.buyers.find((x) => String(x.id) === String(n.buyer_id));
            const t = [l?.name, b ? `to ${b.name}` : ''].filter(Boolean).join(' ');
            if (t) n = { ...n, title: t, _autoTitle: t };
          }
          return n;
        }} onChange={(v) => { setDraft(v); setStage(v.stage); }}
        onSubmit={save} onCancel={onClose}
        extra={(
          <fieldset className="papers">
            <legend>Paperwork</legend>
            {papers.map((p, i) => (
              <label key={p.name} className="field check"><input type="checkbox" checked={!!p.done} onChange={(e) => setPapers((list) => list.map((x, j) => (j === i ? { ...x, done: e.target.checked } : x)))} /><span>{p.name}</span></label>
            ))}
            <p className="muted small">Clay and Laura set this checklist in Settings. Papers needed vary by state.</p>
          </fieldset>
        )}
        danger={deal ? <Btn kind="danger" onClick={async () => { const l = deal.listing_id ? listingsById.get(Number(deal.listing_id)) : null; if ((await ask(l ? 'Delete this sale? Its loads go too, and the listing goes back to Available.' : 'Delete this sale? Its loads go too.'))) { await remove('deals', deal.id); if (l && ['Sold', 'Pending'].includes(l.status) && !data.deals.some((x) => x.id !== deal.id && x.listing_id === l.id)) await update('listings', l.id, { status: 'Available', sold_date: null }); say('Sale deleted.'); onClose(); } }}>Delete</Btn> : null}
        extra={deal && stage !== 'Offer' ? (
          data.loads.some((x) => x.deal_id === deal.id)
            ? <p className="muted small">Load scheduled. See it on the Deliveries tab.</p>
            : <div className="load-cta"><span>Cattle need to move?</span><Btn small kind="ghost" onClick={() => {
                const l = data.listings.find((x) => x.id === deal.listing_id); const b = data.buyers.find((x) => x.id === deal.buyer_id);
                onScheduleLoad({ deal_id: deal.id, route_from: l?.location || 'Wharton, TX', route_to: b?.town || '', head_loaded: deal.head || '', status: 'Scheduled' });
              }}>Schedule the load</Btn></div>
        ) : null} />
    </Modal>
  );
}

// RecordForm that reports its values as they change (for the live totals above).
function FormWatcher({ fields, initial, onChange, onSubmit, onCancel, extra, danger, adjust }) {
  const [v, setV] = useState(() => Object.fromEntries(fields.map((f) => [f.k, initial[f.k] ?? (f.type === 'check' ? false : f.default ?? '')])));
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k, val) => setV((p) => { let n = { ...p, [k]: val }; if (adjust) n = adjust(k, n, p); onChange(n); return n; });
  async function submit(e) {
    e.preventDefault();
    for (const f of fields) if (f.req && !v[f.k]) { setErr(`${f.label} is required.`); return; }
    setBusy(true); setErr('');
    try { await onSubmit(v); } catch (x) { setErr(x.message); setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="form" data-champion-form="off" noValidate>
      <div className="form-grid">{fields.filter((f) => !f.when || f.when(v)).map((f) => <Field key={f.k} f={f} value={v[f.k]} onChange={(val) => set(f.k, val)} />)}</div>
      {extra}
      {err && <p className="form-err" role="alert">{err}</p>}
      <div className="form-actions">{danger}<span className="spacer" /><Btn kind="ghost" onClick={onCancel}>Cancel</Btn><button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save deal'}</button></div>
    </form>
  );
}

export function Deliveries({ preset, onPresetUsed }) {
  const { data, settings, create, update, remove, say, go } = useAdmin();
  const [edit, setEdit] = useState(preset || null);
  useEffect(() => { if (preset) onPresetUsed(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const deals = byId(data.deals);
  const buyers = byId(data.buyers);
  return (
    <>
      <Card pad={false} title="Loads" right={<Btn small kind="ghost" onClick={() => setEdit({})}>+ Schedule a load</Btn>}>
        <Table minWidth={980} rows={data.loads} onRow={(l) => setEdit(l)}
          empty={<Empty title="No loads scheduled.">Schedule pickups with the trucker, miles, freight and papers.</Empty>}
          cols={[
            { key: 'when', label: 'When', w: '12%', render: (l) => <TwoLine main={shortDate(l.pickup_date)} sub={l.pickup_time} /> },
            { key: 'load', label: 'Load', w: '22%', render: (l) => { const d = deals.get(l.deal_id); return <TwoLine main={d?.title || '—'} sub={[l.head_loaded ? `${l.head_loaded} hd` : d?.head ? `${d.head} hd` : '', buyers.get(d?.buyer_id)?.name].filter(Boolean).join(' · ')} />; } },
            { key: 'route', label: 'Route', w: '20%', render: (l) => [l.route_from, l.route_to].filter(Boolean).join(' → ') || '—' },
            { key: 'trucker', label: 'Trucker', w: '13%' },
            { key: 'dist', label: 'Distance', w: '13%', render: (l) => <TwoLine main={l.miles ? `${l.miles} mi` : '—'} sub={l.freight ? `${money(l.freight)} freight` : null} /> },
            { key: 'papers', label: 'Papers', w: '9%', render: (l) => { const p = deals.get(l.deal_id)?.papers || []; const n = p.filter((x) => x.done).length; return p.length ? <Badge kind={n === p.length ? 'green' : 'amber'}>{n} of {p.length}</Badge> : '—'; } },
            { key: 'status', label: 'Status', w: '11%', render: (l) => <Badge kind={l.status === 'Delivered' ? 'green' : l.status === 'Loaded' ? 'purple' : 'blue'}>{l.status}</Badge> },
            { key: 'text', label: '', w: '11%', render: (l) => (l.trucker_phone && l.status !== 'Delivered'
              ? <a className="linkbtn" href={smsHref(l.trucker_phone, loadText(l, deals.get(l.deal_id)))} onClick={(e) => e.stopPropagation()}>Text trucker</a>
              : null) },
          ]} />
      </Card>
      {edit && (
        <Modal title={edit.id ? 'Edit load' : 'Schedule a load'} onClose={() => setEdit(null)} wide>
          <RecordForm fields={loadFields(data.deals)} initial={edit.id || edit.deal_id ? edit : { status: 'Scheduled', route_from: 'Wharton, TX' }} onCancel={() => setEdit(null)} submitLabel="Save load"
            danger={edit.id ? <Btn kind="danger" onClick={async () => { if (await ask('Delete this load?')) { await remove('loads', edit.id); say('Load deleted.'); setEdit(null); } }}>Delete</Btn> : null}
            onSubmit={async (v) => { if (edit.id) await update('loads', edit.id, v); else await create('loads', v); say('Load saved.'); setEdit(null); }} />
        </Modal>
      )}
    </>
  );
}


// The load details a trucker needs, ready to send as a text.
function loadText(l, d) {
  const day = l.pickup_date ? new Date(`${String(l.pickup_date).slice(0, 10)}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : 'date TBD';
  const head = l.head_loaded || d?.head;
  return [
    `CowPimpin' load${d?.title ? `: ${d.title}` : ''}.`,
    `Pickup ${day}${l.pickup_time ? ` at ${l.pickup_time}` : ''}${l.route_from ? `, ${l.route_from}` : ''}.`,
    l.route_to ? `Deliver to ${l.route_to}.` : '',
    head ? `${head} head.` : '',
    l.miles ? `About ${l.miles} miles.` : '',
    'Questions: Clay (979) 541-6703.',
  ].filter(Boolean).join(' ');
}

export function exportDeals(data) {
  const buyers = byId(data.buyers);
  const listings = byId(data.listings);
  downloadCsv(`cowpimpin-deals-${today()}.csv`,
    ['Deal', 'Stage', 'Buyer', 'Listing', 'Lot', 'Head', 'Priced by', 'Price', 'Sale total', 'Deposit', 'Deposit paid', 'Referrer', "Finder's fee", 'Fee paid', 'Closed'],
    data.deals.map((d) => {
      const l = listings.get(d.listing_id);
      return [d.title, d.stage, buyers.get(d.buyer_id)?.name || '', l?.name || '', l?.lot || '', d.head, d.priced_by, d.price, dealTotal(d) || '', d.deposit, d.deposit_paid ? 'Yes' : 'No', d.referrer, referralFee(d) || '', d.referral_paid ? 'Yes' : 'No', d.closed_on ? String(d.closed_on).slice(0, 10) : ''];
    }));
}

// Opening a deal from a listing or from Money. "Schedule the load" hands off to Pipeline → Trucking.
export function DealModal({ deal, onClose }) {
  const { go } = useAdmin();
  return (
    <DealEditor deal={deal?.id ? deal : null} onClose={onClose}
      onScheduleLoad={(prefill) => { globalThis.__cpLoadPrefill = prefill; onClose(); go('/admin/pipeline?tab=trucking'); }} />
  );
}
