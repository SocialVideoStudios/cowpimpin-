'use client';
// Referrals: the people who send Clay buyers, what they sent, and the $50-a-head finder's fee he owes them.
import { useMemo, useState } from 'react';
import { useAdmin, byId, referralPayout, FINDERS_FEE } from '../store';
import { PageHead, Stat, Card, Table, TwoLine, Badge, Btn, Empty, Modal, money, shortDate, today, telHref, downloadCsv, RemoveLink, ask } from '../ui';
import BuyerPicker from '../buyer-picker';

const STATUS = ['Waiting on sale', 'To pay', 'Paid'];
const ORDER = { 'To pay': 0, 'Waiting on sale': 1, Paid: 2 };
const STATUS_KIND = { 'Waiting on sale': 'gray', 'To pay': 'rust', Paid: 'green' };

export default function Referrals() {
  const { data, update, remove, say } = useAdmin();
  const [refEdit, setRefEdit] = useState(null);     // a referrer to add or edit
  const [recEdit, setRecEdit] = useState(null);     // a referral to record or edit
  const [paying, setPaying] = useState(null);       // a referral being marked paid
  const [show, setShow] = useState('open');
  const referrers = byId(data.referrers);
  const buyers = byId(data.buyers);
  const sellersById = byId(data.sellers);
  const leadsById = byId(data.leads);
  const sentWho = (r) => {
    if (r.buyer_id && buyers.get(r.buyer_id)) return <TwoLine main={buyers.get(r.buyer_id).name} sub="Buyer" />;
    if (r.seller_id && sellersById.get(r.seller_id)) return <TwoLine main={sellersById.get(r.seller_id).name} sub="Seller" />;
    const ld = leadsById.get(r.lead_id);
    if (ld) return <TwoLine main={ld.name} sub={`${ld.kind || 'Buyer'} lead · not a client yet`} />;
    return <span className="muted small">Not set</span>;
  };
  const listings = byId(data.listings);
  const R = data.referrals;
  const toPay = R.filter((r) => r.status === 'To pay');
  const waiting = R.filter((r) => r.status === 'Waiting on sale');
  const year = String(new Date().getFullYear());
  const paidYear = R.filter((r) => r.status === 'Paid' && String(r.paid_on || '').startsWith(year));
  const rows = R.filter((r) => (show === 'open' ? r.status !== 'Paid' : show === 'paid' ? r.status === 'Paid' : true))
    .sort((a, b) => (ORDER[a.status] ?? 9) - (ORDER[b.status] ?? 9) || String(b.created_at).localeCompare(String(a.created_at)));

  const perReferrer = useMemo(() => data.referrers.map((p) => {
    const mine = R.filter((r) => r.referrer_id === p.id);
    return { ...p, count: mine.length, earned: mine.filter((r) => r.status === 'Paid').reduce((a, r) => a + referralPayout(r), 0), owed: mine.filter((r) => r.status === 'To pay').reduce((a, r) => a + referralPayout(r), 0) };
  }).sort((a, b) => b.owed - a.owed || b.earned - a.earned || a.name.localeCompare(b.name)), [data.referrers, R]);

  function exportAll() {
    downloadCsv(`cowpimpin-referrals-${today()}.csv`,
      ['Referrer', 'Referrer phone', 'Sent', 'Listing', 'Lot', 'Head sold', 'Rate', 'Payout', 'Status', 'Paid on', 'Check #', 'Notes'],
      R.map((r) => { const p = referrers.get(r.referrer_id); const l = listings.get(r.listing_id); return [p?.name, p?.phone, buyers.get(r.buyer_id)?.name || sellersById.get(r.seller_id)?.name || leadsById.get(r.lead_id)?.name, l?.name, l?.lot, r.head, r.rate, referralPayout(r), r.status, r.paid_on ? String(r.paid_on).slice(0, 10) : '', r.check_no, r.notes]; }));
  }

  return (
    <>
      <PageHead title="Referrals" sub={`People who send Clay buyers or sellers. They get $${FINDERS_FEE} a head once the sale is paid. Tap a row to edit it.`}
        actions={<>
          <Btn kind="ghost" disabled={!R.length} onClick={exportAll}>Export</Btn>
          <Btn kind="ghost" onClick={() => setRefEdit({})}>+ Add a referrer</Btn>
          <Btn onClick={() => setRecEdit({})}>+ Record a referral</Btn>
        </>} />

      <section className="stats3">
        <Stat label="To pay now" value={money(toPay.reduce((a, r) => a + referralPayout(r), 0))} sub={toPay.length ? `${toPay.length} payout${toPay.length === 1 ? '' : 's'} · sale is paid` : 'nobody waiting'} tone={toPay.length ? 'rust' : undefined} />
        <Stat label="Waiting on the sale" value={money(waiting.reduce((a, r) => a + referralPayout(r), 0))} sub={`${waiting.length} referral${waiting.length === 1 ? '' : 's'} not paid in yet`} />
        <Stat label={`Paid in ${year}`} value={money(paidYear.reduce((a, r) => a + referralPayout(r), 0))} sub={`${paidYear.reduce((a, r) => a + (Number(r.head) || 0), 0)} head referred`} tone="green" />
      </section>

      <Card pad={false} title="Payouts" right={
        <div className="chips">{[['open', 'Open'], ['paid', 'Paid'], ['all', 'All']].map(([id, label]) => <button key={id} type="button" className={`chip${show === id ? ' on' : ''}`} onClick={() => setShow(id)}>{label}</button>)}</div>}>
        <Table minWidth={900} rows={rows} onRow={(r) => setRecEdit(r)}
          empty={<Empty title={R.length ? 'Nothing here.' : 'No referrals yet.'} action={!R.length && <Btn onClick={() => setRecEdit({})}>+ Record a referral</Btn>}>
            {R.length ? 'Try another filter.' : 'When someone sends Clay a buyer, record it here. Sales with a "Referred by" name show up on their own.'}</Empty>}
          cols={[
            { key: 'who', label: 'Referrer', w: '19%', render: (r) => { const p = referrers.get(r.referrer_id); return <TwoLine main={p?.name || '—'} sub={p?.phone ? <a href={telHref(p.phone)} onClick={(e) => e.stopPropagation()}>{p.phone}</a> : null} />; } },
            { key: 'buyer', label: 'Sent', w: '16%', render: (r) => sentWho(r) },
            { key: 'listing', label: 'Cattle', w: '23%', render: (r) => { const l = listings.get(r.listing_id); return l ? <TwoLine main={l.name} sub={l.lot ? `Lot ${l.lot}` : null} /> : <span className="muted small">Listing not set</span>; } },
            { key: 'pay', label: 'Payout', w: '16%', render: (r) => (r.head ? <TwoLine main={<strong>{money(referralPayout(r))}</strong>} sub={`${r.head} hd × ${money(r.rate || FINDERS_FEE)}`} /> : <TwoLine main={`${money(r.rate || FINDERS_FEE)}/hd`} sub="when it sells" />) },
            { key: 'status', label: 'Status', w: '14%', render: (r) => <TwoLine main={<Badge kind={STATUS_KIND[r.status]}>{r.status}</Badge>} sub={r.status === 'Paid' ? [r.paid_on && shortDate(r.paid_on), r.check_no && `#${r.check_no}`].filter(Boolean).join(' · ') : null} /> },
            { key: 'act', label: '', w: '12%', render: (r) => (r.status !== 'Paid' && !r.head
              ? <span className="muted small">Fee set when it sells</span>
              : r.status !== 'Paid'
              ? <Btn small kind={r.status === 'To pay' ? 'primary' : 'ghost'} onClick={(e) => { e.stopPropagation(); setPaying(r); }}>Mark paid</Btn>
              : <button type="button" className="linkbtn muted-link" onClick={async (e) => { e.stopPropagation(); await update('referrals', r.id, { status: 'To pay', paid_on: null, check_no: null }); say('Marked unpaid.'); }}>Undo</button>) },
          ]} />
      </Card>

      <Card pad={false} title="Referrers" right={<span className="muted small">Tap a referrer to edit</span>}>
        <Table minWidth={640} rows={perReferrer} onRow={(p) => setRefEdit(p)}
          empty={<Empty title="No referrers yet." action={<Btn onClick={() => setRefEdit({})}>+ Add a referrer</Btn>}>Add the people who send Clay buyers.</Empty>}
          cols={[
            { key: 'name', label: 'Referrer', w: '28%', render: (p) => <TwoLine main={p.name} sub={p.notes} /> },
            { key: 'phone', label: 'Phone', w: '20%', render: (p) => (p.phone ? <a href={telHref(p.phone)} onClick={(e) => e.stopPropagation()}>{p.phone}</a> : '—') },
            { key: 'count', label: 'Referrals', w: '14%' },
            { key: 'owed', label: 'Owed now', w: '18%', render: (p) => (p.owed ? <strong className="warn-text">{money(p.owed)}</strong> : <span className="muted">—</span>) },
            { key: 'earned', label: 'Paid so far', w: '20%', render: (p) => money(p.earned) },
            { key: 'rm', label: '', w: '8%', render: (p) => <RemoveLink confirmText={refRemoveText(p, data)} onRemove={async () => { await remove('referrers', p.id); say(`${p.name} removed.`); }} /> },
          ]} />
      </Card>

      {refEdit && <ReferrerForm referrer={refEdit} onClose={() => setRefEdit(null)} />}
      {recEdit && <ReferralForm referral={recEdit} onClose={() => setRecEdit(null)} onAddReferrer={() => setRefEdit({})} />}
      {paying && <PayForm referral={paying} onClose={() => setPaying(null)} />}
    </>
  );
}

function ReferrerForm({ referrer, onClose }) {
  const { data, create, update, remove, say } = useAdmin();
  const [v, setV] = useState({ name: referrer.name || '', phone: referrer.phone || '', email: referrer.email || '', notes: referrer.notes || '' });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  async function save(e) {
    e.preventDefault();
    if (!v.name.trim()) { setErr('Add their name.'); return; }
    const dup = data.referrers.find((p) => p.id !== referrer.id && p.name.trim().toLowerCase() === v.name.trim().toLowerCase());
    if (dup) { setErr(`${dup.name} is already a referrer.`); return; }
    try {
      if (referrer.id) await update('referrers', referrer.id, v); else await create('referrers', v);
      say(referrer.id ? 'Saved.' : `${v.name} added as a referrer.`); onClose();
    } catch (x) { setErr(x.message); }
  }
  return (
    <Modal title={referrer.id ? 'Edit referrer' : 'Add a referrer'} onClose={onClose}>
      <form className="form" onSubmit={save} data-champion-form="off" noValidate>
        <div className="form-grid">
          <label className="field"><span className="field-l">Name *</span><input autoFocus value={v.name} onChange={set('name')} placeholder="Joe Smith" /></label>
          <label className="field half"><span className="field-l">Phone</span><input type="tel" value={v.phone} onChange={set('phone')} /></label>
          <label className="field half"><span className="field-l">Email</span><input type="email" value={v.email} onChange={set('email')} /></label>
          <label className="field"><span className="field-l">Notes</span><input value={v.notes} onChange={set('notes')} placeholder="Pays by check, sale barn regular…" /></label>
        </div>
        {err && <p className="form-err" role="alert">{err}</p>}
        <div className="form-actions">
          {referrer.id && <Btn kind="danger" onClick={async () => { if ((await ask(refRemoveText(referrer, data)))) { await remove('referrers', referrer.id); say(`${referrer.name} removed.`); onClose(); } }}>Remove referrer</Btn>}
          <span className="spacer" /><Btn kind="ghost" onClick={onClose}>Cancel</Btn><button className="btn btn-primary" type="submit">{referrer.id ? 'Save' : 'Add referrer'}</button>
        </div>
      </form>
    </Modal>
  );
}

function ReferralForm({ referral, onClose, onAddReferrer }) {
  const { data, create, update, remove, say } = useAdmin();
  const listings = [...data.listings].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  const [v, setV] = useState({
    referrer_id: referral.referrer_id ? String(referral.referrer_id) : '', buyer_id: referral.buyer_id || '', listing_id: referral.listing_id ? String(referral.listing_id) : '',
    head: referral.head ?? '', rate: referral.rate ?? FINDERS_FEE, status: referral.status || 'Waiting on sale',
    paid_on: referral.paid_on ? String(referral.paid_on).slice(0, 10) : '', check_no: referral.check_no || '', notes: referral.notes || '',
  });
  const [err, setErr] = useState('');
  const set = (k) => (e) => {
    const val = e.target.value;
    setV((p) => {
      const n = { ...p, [k]: val };
      if (k === 'listing_id' && !p.head) { const l = data.listings.find((x) => String(x.id) === val); if (l?.head) n.head = l.head; }
      if (k === 'status' && val === 'Paid' && !p.paid_on) n.paid_on = today();
      return n;
    });
  };
  const payout = referralPayout(v);
  const fromDeal = referral.deal_id ? data.deals.find((d) => d.id === referral.deal_id) : null;
  async function save(e) {
    e.preventDefault();
    if (!v.referrer_id) { setErr('Pick who made the referral.'); return; }
    const body = { ...v, referrer_id: Number(v.referrer_id), buyer_id: v.buyer_id ? Number(v.buyer_id) : null, listing_id: v.listing_id ? Number(v.listing_id) : null, head: v.head === '' ? null : Number(v.head), rate: Number(v.rate) || FINDERS_FEE, paid_on: v.status === 'Paid' ? (v.paid_on || today()) : null, check_no: v.status === 'Paid' ? v.check_no : null };
    try {
      if (referral.id) await update('referrals', referral.id, body); else await create('referrals', body);
      say(referral.id ? 'Saved.' : 'Referral recorded.'); onClose();
    } catch (x) { setErr(x.message); }
  }
  return (
    <Modal title={referral.id ? 'Referral' : 'Record a referral'} onClose={onClose}>
      {fromDeal && <p className="muted small">From the deal “{fromDeal.title}”. Changes to head count on the deal carry over here.</p>}
      <form className="form" onSubmit={save} data-champion-form="off" noValidate>
        <div className="form-grid">
          <div className="field"><span className="field-l">Referred by *</span>
            <select value={v.referrer_id} onChange={set('referrer_id')}><option value="">Choose the referrer…</option>{[...data.referrers].sort((a, b) => a.name.localeCompare(b.name)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            <small>Not on the list? <button type="button" className="linkbtn" onClick={onAddReferrer}>Add a referrer</button></small></div>
          <div className="field"><span className="field-l">Buyer they sent</span><BuyerPicker value={v.buyer_id} onChange={(id) => setV((p) => ({ ...p, buyer_id: id }))} /></div>
          <label className="field"><span className="field-l">Listing they bought</span>
            <select value={v.listing_id} onChange={set('listing_id')}><option value="">Choose the listing…</option>{listings.map((l) => <option key={l.id} value={l.id}>{l.name}{l.lot ? ` · Lot ${l.lot}` : ''}{l.status === 'Sold' ? ' (sold)' : ''}</option>)}</select></label>
          <label className="field half"><span className="field-l">Head sold</span><input inputMode="numeric" value={v.head} onChange={set('head')} /></label>
          <label className="field half"><span className="field-l">Per head ($)</span><input inputMode="decimal" value={v.rate} onChange={set('rate')} /></label>
          <div className="field"><span className="field-l">Status</span>
            <div className="chips seg">{STATUS.map((s) => <button key={s} type="button" className={`chip${v.status === s ? ' on' : ''}`} onClick={() => set('status')({ target: { value: s } })}>{s}</button>)}</div>
            <small>{v.status === 'Waiting on sale' ? 'The buyer hasn’t paid for the cattle yet.' : v.status === 'To pay' ? 'The sale is paid. Time to pay the referrer.' : 'The referrer has been paid.'}</small></div>
          {v.status === 'Paid' && <>
            <label className="field half"><span className="field-l">Paid on</span><input type="date" value={v.paid_on} onChange={set('paid_on')} /></label>
            <label className="field half"><span className="field-l">Check #</span><input value={v.check_no} onChange={set('check_no')} placeholder="Optional" /></label>
          </>}
          <label className="field"><span className="field-l">Notes</span><input value={v.notes} onChange={set('notes')} /></label>
        </div>
        <p className="sale-total">Payout: <strong>{money(payout)}</strong> <span className="muted small">({v.head || 0} head × {money(Number(v.rate) || FINDERS_FEE)})</span></p>
        {err && <p className="form-err" role="alert">{err}</p>}
        <div className="form-actions">
          {referral.id && !referral.deal_id && <Btn kind="danger" onClick={async () => { if ((await ask('Delete this referral?'))) { await remove('referrals', referral.id); say('Deleted.'); onClose(); } }}>Delete</Btn>}
          <span className="spacer" /><Btn kind="ghost" onClick={onClose}>Cancel</Btn><button className="btn btn-primary" type="submit">{referral.id ? 'Save' : 'Record referral'}</button>
        </div>
      </form>
    </Modal>
  );
}

function PayForm({ referral, onClose }) {
  const { data, update, say } = useAdmin();
  const p = data.referrers.find((x) => x.id === referral.referrer_id);
  const [paidOn, setPaidOn] = useState(today());
  const [check, setCheck] = useState('');
  return (
    <Modal title={`Pay ${p?.name || 'the referrer'}`} onClose={onClose}>
      <p className="sale-total">Finder's fee: <strong>{money(referralPayout(referral))}</strong> <span className="muted small">({referral.head || 0} head × {money(referral.rate || FINDERS_FEE)})</span></p>
      {referral.status === 'Waiting on sale' && <p className="note">The sale isn't marked paid yet. Clay usually pays after the buyer's funds clear.</p>}
      <div className="form-grid">
        <label className="field half"><span className="field-l">Paid on</span><input type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} /></label>
        <label className="field half"><span className="field-l">Check #</span><input value={check} onChange={(e) => setCheck(e.target.value)} placeholder="Optional" /></label>
      </div>
      <div className="form-actions"><span className="spacer" /><Btn kind="ghost" onClick={onClose}>Cancel</Btn>
        <Btn onClick={async () => { await update('referrals', referral.id, { status: 'Paid', paid_on: paidOn || today(), check_no: check || null }); say(`Marked paid. ${p?.name || 'The referrer'} got ${money(referralPayout(referral))}.`); onClose(); }}>Mark paid</Btn></div>
    </Modal>
  );
}

// What removing a referrer takes with it, in plain words.
function refRemoveText(p, data) {
  const mine = data.referrals.filter((r) => r.referrer_id === p.id);
  const paid = mine.filter((r) => r.status === 'Paid').length;
  if (!mine.length) return `Remove ${p.name} as a referrer? This can't be undone.`;
  return `Remove ${p.name} as a referrer? Their ${mine.length} referral${mine.length > 1 ? 's' : ''}${paid ? ` (${paid} already paid)` : ''} and finder's fee records go too. Sales stay. This can't be undone.`;
}
