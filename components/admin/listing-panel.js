'use client';
// One listing, everything the team does with it: status, the sale, a hold, which buyers
// it went to (and how interested they are), what similar cattle sold for, and team notes.
// The cattle themselves (name, price, head, photos, write-up) come from HerdYard.
import { useEffect, useMemo, useState } from 'react';
import { useAdmin, api, byId, dealTotal, matchLevel, buyerRank, buyerResting, pricePerHead, PRICED_BY, referralPayout, FINDERS_FEE, dealProfit } from './store';
import { Modal, Badge, Btn, money, shortDate, today, telHref, RecordForm, dateRange } from './ui';
import { HY_MANAGE } from './shared';
import BuyerPicker from './buyer-picker';
import SellerPicker from './seller-picker';
import ActivityMap from './activity-map';
import { DealModal } from './screens/Deals';
import { spendFields } from './forms';

const INTEREST = ['Interested', 'Wants a price', 'Passed', 'No answer'];
const INTEREST_KIND = { Interested: 'green', 'Wants a price': 'amber', Passed: 'gray', 'No answer': 'gray' };
const first = (name) => String(name || '').trim().split(/\s+/)[0] || 'there';

export function listingSale(l, data) {
  const d = data.deals.filter((x) => x.listing_id === l.id).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
  return d || null;
}

export default function ListingPanel({ listing, onClose, startView = 'main' }) {
  const { data, update, say } = useAdmin();
  const l = data.listings.find((x) => x.id === listing.id) || listing;
  const [view, setView] = useState(startView); // main | sell | send | hold
  const [notes, setNotes] = useState(l.notes || '');
  const buyers = byId(data.buyers);
  const sale = listingSale(l, data);
  const sends = data.sends.filter((s) => s.listing_id === l.id);
  const facts = [l.head ? `${l.head} hd` : '', l.breed, l.location, l.lot ? `Lot ${l.lot}` : ''].filter(Boolean).join(' · ');

  if (view === 'sell') return <RecordSale l={l} onClose={onClose} onBack={() => setView('main')} />;
  if (view === 'send') return <SendToBuyers l={l} onClose={onClose} onBack={() => setView('main')} />;
  if (view === 'hold') return <HoldForm l={l} onClose={onClose} onBack={() => setView('main')} />;
  if (view === 'map') return <ActivityMap listing={l} onClose={() => setView('main')} />;
  if (view === 'spend') return <SpendForm l={l} onClose={() => setView('main')} />;
  if (view === 'deal' && sale) return <DealModal deal={sale} onClose={() => setView('main')} />;

  async function setStatus(s) {
    if (s === l.status) return;
    const patch = { status: s };
    if (s === 'Sold') { patch.sold_date = today(); patch.still_posted = true; }
    if (s !== 'Sold') { patch.sold_date = null; patch.still_posted = false; }
    await update('listings', l.id, patch);
    say(s === 'Sold' && !sale ? 'Marked sold. Now record who bought it.' : `Marked ${s.toLowerCase()}.`);
  }

  return (
    <Modal title="Listing" onClose={onClose} wide>
      <div className="lp">
        <div className="hy-card">
          {l.image && <img src={l.image} alt="" className="hy-img" loading="lazy" onError={(e) => { e.currentTarget.style.display = 'none'; }} />}
          <div className="hy-info">
            <div className="hy-top"><strong>{l.name}</strong>{l.hy_id && (l.hy_removed ? <Badge kind="rust">Off HerdYard</Badge> : <Badge kind="green">On HerdYard</Badge>)}</div>
            <span className="hy-price">{l.price || '—'}{l.price_unit ? ` ${l.price_unit}` : ''}</span>
            {facts && <span className="muted small block">{facts}</span>}
            <div className="btn-row tight">
              {l.herdyard_url && <a className="btn btn-ghost btn-sm" href={l.herdyard_url} target="_blank" rel="noopener noreferrer">View on HerdYard ↗</a>}
              {l.hy_id && <a className="btn btn-ghost btn-sm" href={HY_MANAGE} target="_blank" rel="noopener noreferrer">Edit in HerdYard ↗</a>}
            </div>
          </div>
        </div>

        <section className="lp-row">
          <span className="lp-l">Status</span>
          <div className="chips seg">
            {['Available', 'Pending', 'Sold'].map((s) => <button key={s} type="button" className={`chip${l.status === s ? ' on' : ''}`} aria-pressed={l.status === s} onClick={() => setStatus(s)}>{s}</button>)}
          </div>
        </section>

        <PeopleBox l={l} sale={sale} buyers={buyers} onRecord={() => setView('sell')} onMap={() => setView('map')} onDeal={() => setView('deal')} />
        {l.status === 'Sold' && !sale && !l.hy_history && <SaleBox l={l} sale={sale} buyers={buyers} onRecord={() => setView('sell')} />}

        {l.status !== 'Sold' && <HoldBox l={l} buyers={buyers} onHold={() => setView('hold')} />}

        {l.status !== 'Sold' && (
          <section className="lp-box">
            <div className="lp-head"><h3>Buyers</h3><Btn small onClick={() => setView('send')}>Send to buyers</Btn></div>
            {sends.length ? <InterestList sends={sends} buyers={buyers} /> : <p className="muted small">Not sent to anyone yet. "Send to buyers" picks the buyers it matches for you.</p>}
          </section>
        )}
        {l.status === 'Sold' && sends.length > 0 && <p className="muted small">Went out to {sends.length} buyer{sends.length === 1 ? '' : 's'}.</p>}

        <MarketingBox l={l} sale={sale} onAdd={() => setView('spend')} />
        <Comps l={l} />

        <section className="lp-box">
          <div className="lp-head"><h3>Team notes</h3><span className="muted small">Only the team sees these</span></div>
          <textarea className="lp-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Seller wants it gone by March. Clay has seen them." />
          {notes !== (l.notes || '') && <div><Btn small onClick={async () => { await update('listings', l.id, { notes }); say('Notes saved.'); }}>Save notes</Btn></div>}
        </section>

        <details className="lp-more">
          <summary>Category for matching: <strong>{l.category || 'not set'}</strong></summary>
          <CategoryPick l={l} />
        </details>
      </div>
    </Modal>
  );
}

function SaleBox({ l, sale, buyers, onRecord }) {
  const { go } = useAdmin();
  if (sale) {
    const total = dealTotal(sale);
    const b = buyers.get(sale.buyer_id);
    const per = sale.head && total ? total / sale.head : null;
    return (
      <section className="lp-box sale">
        <div className="lp-head"><h3>{sale.stage === 'Paid' ? 'Sold' : 'Sale in progress'}</h3><Badge kind={sale.stage === 'Paid' ? 'green' : 'amber'}>{sale.stage}</Badge></div>
        <p className="sale-line"><strong>{b ? b.name : <span className="warn-text">Who bought it? Add the buyer on the deal</span>}</strong>{sale.head ? ` · ${sale.head} hd` : ''}{per ? ` · ${money(per)}/hd` : ''}{total ? <> · <strong>{money(total)}</strong></> : ''}{sale.closed_on ? ` · ${shortDate(sale.closed_on)}` : ''}</p>
        <button type="button" className="linkbtn" onClick={() => setView('deal')}>Open the deal</button>
      </section>
    );
  }
  if (l.status === 'Sold' && l.hy_history) {
    return (
      <section className="lp-row">
        <span className="lp-l">Sale</span>
        <span className="muted small grow-1">Sold on HerdYard before the manager was set up.</span>
        <button type="button" className="linkbtn" onClick={onRecord}>Record who bought it</button>
      </section>
    );
  }
  if (l.status === 'Sold') {
    return (
      <section className="lp-box ask">
        <div className="lp-head"><h3>Who bought it?</h3></div>
        <p className="small">It's marked sold, but the sale isn't recorded. Takes 20 seconds.</p>
        <div><Btn onClick={onRecord}>Record the sale</Btn></div>
      </section>
    );
  }
  return (
    <section className="lp-row">
      <span className="lp-l">Sale</span>
      <button type="button" className="linkbtn" onClick={onRecord}>A buyer said yes? Record the sale</button>
    </section>
  );
}

function HoldBox({ l, buyers, onHold }) {
  const { update, say } = useAdmin();
  const holder = l.hold_buyer_id ? buyers.get(l.hold_buyer_id) : null;
  if (holder || l.hold_until) {
    const late = l.hold_until && String(l.hold_until).slice(0, 10) < today();
    return (
      <section className="lp-row hold">
        <span className="lp-l">On hold</span>
        <span className="grow-1">For <strong>{holder?.name || 'a buyer'}</strong>{l.hold_until ? ` until ${shortDate(l.hold_until)}` : ''}{late ? ' (ran out)' : ''}. If no deposit by then, it opens back up and the next interested buyer goes on the call list.</span>
        <button type="button" className="linkbtn" onClick={async () => { await update('listings', l.id, { hold_buyer_id: null, hold_until: null, status: l.status === 'Pending' ? 'Available' : l.status }); say('Hold released.'); }}>Release</button>
      </section>
    );
  }
  return (
    <section className="lp-row">
      <span className="lp-l">Hold</span>
      <button type="button" className="linkbtn" onClick={onHold}>Hold for a buyer until a date</button>
    </section>
  );
}

function InterestList({ sends, buyers }) {
  const { update, say } = useAdmin();
  const order = { Interested: 0, 'Wants a price': 1, 'No answer': 2, Passed: 3 };
  const rows = [...sends].sort((a, b) => (order[a.interest] ?? 9) - (order[b.interest] ?? 9));
  const counts = INTEREST.map((k) => [k, sends.filter((s) => s.interest === k).length]).filter(([, n]) => n);
  return (
    <>
      <p className="muted small">{counts.map(([k, n]) => `${n} ${k.toLowerCase()}`).join(' · ')}. Tap how each one answered.</p>
      <ul className="interest">
        {rows.map((s) => {
          const b = buyers.get(s.buyer_id);
          return (
            <li key={s.id}>
              <span className="who"><strong>{b?.name || 'Buyer'}</strong><span className="muted small">{s.channel ? `${s.channel} · ` : ''}{shortDate(String(s.sent_at).slice(0, 10))}</span></span>
              <span className="chips seg mini">
                {INTEREST.map((k) => <button key={k} type="button" className={`chip ${s.interest === k ? `on k-${INTEREST_KIND[k]}` : ''}`} aria-pressed={s.interest === k} onClick={async () => { if (s.interest !== k) { await update('sends', s.id, { interest: k }); say(`${b?.name || 'Buyer'}: ${k.toLowerCase()}.`); } }}>{k}</button>)}
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}

// What similar cattle sold for, from Clay's own closed deals.
function Comps({ l }) {
  const { data } = useAdmin();
  const listings = byId(data.listings);
  const rows = data.deals
    .filter((d) => d.stage === 'Paid' && d.listing_id !== l.id && d.head && listings.get(d.listing_id)?.category && listings.get(d.listing_id).category === l.category)
    .sort((a, b) => String(b.closed_on || b.created_at).localeCompare(String(a.closed_on || a.created_at)))
    .slice(0, 3)
    .map((d) => ({ d, per: dealTotal(d) / d.head, l: listings.get(d.listing_id) }))
    .filter((x) => x.per > 0);
  if (!l.category || !rows.length) return null;
  const lo = Math.min(...rows.map((x) => x.per)); const hi = Math.max(...rows.map((x) => x.per));
  return (
    <section className="lp-box">
      <div className="lp-head"><h3>What similar cattle sold for</h3></div>
      <p className="small">Last {rows.length} {l.category.toLowerCase()} sale{rows.length === 1 ? '' : 's'}: <strong>{lo === hi ? money(lo) : `${money(lo)}–${money(hi)}`}</strong> a head.</p>
      <ul className="muted small comps">{rows.map(({ d, per, l: x }) => <li key={d.id}>{x.name}{d.head ? `, ${d.head} hd` : ''}: {money(per)}/hd{d.closed_on ? `, ${shortDate(d.closed_on)}` : ''}</li>)}</ul>
    </section>
  );
}

function CategoryPick({ l }) {
  const { update, say } = useAdmin();
  const opts = ['Bred females', 'Bred heifers', 'Pairs', 'Replacement heifers', 'Young cows', 'Herd sire', 'Registered', 'Seed stock', 'Commercial', 'Stocker', 'Feeder', 'Fed/finished', 'Show'];
  return (
    <div className="chips" style={{ marginTop: 10 }}>
      {opts.map((c) => <button key={c} type="button" className={`chip${l.category === c ? ' on' : ''}`} onClick={async () => { await update('listings', l.id, { category: c }); say('Category saved. Matches update right away.'); }}>{c}</button>)}
    </div>
  );
}

// ---------- Record the sale ----------
function RecordSale({ l, onClose, onBack }) {
  const { data, settings, create, update, say } = useAdmin();
  const per = pricePerHead(l);
  const [v, setV] = useState({
    buyer_id: l.hold_buyer_id ? String(l.hold_buyer_id) : '', head: l.head || '', priced_by: /pair/i.test(l.price_unit || '') ? 'Per pair' : 'Per head',
    price: per || '', closed_on: today(), paid: true, deposit: '', commission: '', referrer: '',
  });
  // Clay's usual commission (Settings → Deal terms) fills in until someone types their own.
  const usual = (n) => { const t = settings.deal_terms || {}; const ph = Number(t.commission_per_head) || 0; const pct = Number(t.commission_pct) || 0; const head = Number(n.head) || 0; const price = Number(String(n.price).replace(/[$,]/g, '')) || 0; const c = ph ? ph * head : pct ? Math.round(price * head * pct) / 100 : 0; return c ? String(c) : ''; };
  useEffect(() => { setV((p) => (p.commission === '' && !p.comTouched && usual(p) ? { ...p, commission: usual(p), autoCom: usual(p) } : p)); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const buyers = [...data.buyers].sort((a, b) => a.name.localeCompare(b.name));
  const set = (k) => (e) => setV((p) => {
    const n = { ...p, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value };
    if (k === 'commission') n.comTouched = true;
    if ((k === 'head' || k === 'price') && !p.comTouched) { n.commission = usual(n); n.autoCom = n.commission; }
    if (k === 'buyer_id') { // whoever sent this buyer gets the finder's fee
      const b = data.buyers.find((x) => String(x.id) === String(n.buyer_id));
      if (!p.referrer || p.referrer === p.autoRef) {
        // Whoever was already linked to this listing, otherwise whoever referred the buyer.
        const open = data.referrals.find((r) => r.listing_id === l.id && !r.deal_id && r.status !== 'Paid');
        const fromListing = open ? data.referrers.find((x) => x.id === open.referrer_id)?.name : '';
        n.referrer = fromListing || (b?.referrer && b.referrer !== 'None' ? b.referrer : ''); n.autoRef = n.referrer;
      }
    }
    return n;
  });
  useEffect(() => { if (v.buyer_id) set('buyer_id')({ target: { value: v.buyer_id, type: 'select' } }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const total = dealTotal({ ...v, price: v.price, head: v.head });
  async function save(e) {
    e.preventDefault();
    if (!v.buyer_id) { setErr('Pick who bought it.'); return; }
    if (!(parseFloat(String(v.price).replace(/[$,\s]/g, '')) > 0)) { setErr('Add what it sold for.'); return; }
    setBusy(true); setErr('');
    try {
      const b = data.buyers.find((x) => String(x.id) === String(v.buyer_id));
      const papers = (settings.paperwork_checklist || []).map((name) => ({ name, done: false }));
      await create('deals', {
        title: `${l.name} to ${b?.name || 'buyer'}`, listing_id: l.id, buyer_id: Number(v.buyer_id), head: v.head, priced_by: v.priced_by, price: v.price,
        stage: v.paid ? 'Paid' : 'Deposit', closed_on: v.paid ? v.closed_on : null, referrer: v.referrer || 'None', papers,
        deposit: v.paid ? null : (v.deposit || null), deposit_paid: !v.paid && !!v.deposit, commission: v.commission || null,
      });
      if (v.paid) {
        await update('listings', l.id, { status: 'Sold', sold_date: v.closed_on || today(), still_posted: true, hold_buyer_id: null, hold_until: null });
        if (b?.buyer_type === 'One-time') await update('buyers', b.id, { status: 'Done' });
        say(l.hy_id && !l.hy_sold && !l.hy_history ? 'Sale recorded. Mark it sold in HerdYard too.' : 'Sale recorded.');
      } else {
        // Deposit only: the cattle are spoken for, not sold yet.
        await update('listings', l.id, { status: 'Pending', hold_buyer_id: null, hold_until: null });
        say('Deposit recorded. The listing is Pending; finish the deal on the Deals page when it ships and pays.');
      }
      onClose();
    } catch (x) { setErr(x.message); setBusy(false); }
  }
  return (
    <Modal title="Record the sale" onClose={onClose}>
      <p className="muted small">{l.name}{l.lot ? ` · Lot ${l.lot}` : ''}</p>
      <form className="form" onSubmit={save} data-champion-form="off" noValidate>
        <div className="form-grid">
          <div className="field"><span className="field-l">Sold to *</span>
            <BuyerPicker value={v.buyer_id} onChange={(id) => set('buyer_id')({ target: { value: String(id), type: 'select' } })} autoFocus={!v.buyer_id} />
            <small>Finds buyers and leads. Not in the system yet? Add them right here.</small></div>
          <label className="field half"><span className="field-l">Head</span><input inputMode="numeric" value={v.head} onChange={set('head')} /></label>
          <label className="field half"><span className="field-l">Priced</span><select value={v.priced_by} onChange={set('priced_by')}>{PRICED_BY.map((p) => <option key={p}>{p}</option>)}</select></label>
          <label className="field half"><span className="field-l">Sold for ($) *</span><input inputMode="decimal" value={v.price} onChange={set('price')} placeholder="2,450" /></label>
          <label className="field half"><span className="field-l">Date</span><input type="date" value={v.closed_on} onChange={set('closed_on')} /></label>
          <label className="field half"><span className="field-l">Referred by</span><input value={v.referrer} onChange={set('referrer')} placeholder="Name, or leave blank" list="referrer-names" /><datalist id="referrer-names">{data.referrers.map((p) => <option key={p.id} value={p.name} />)}</datalist><small>{v.referrer ? `${v.referrer} gets $50 a head when it's paid.` : 'Whoever sent this buyer gets $50 a head.'}</small></label>
          <label className="field half"><span className="field-l">Clay's commission ($)</span><input inputMode="decimal" value={v.commission} onChange={set('commission')} placeholder="What Clay earns" /><small>{v.autoCom && v.commission === v.autoCom ? 'Filled from Clay’s usual commission. Change it if this one is different.' : 'Sets what the seller gets: sale minus commission.'}</small></label>
          <label className="field half check"><input type="checkbox" checked={v.paid} onChange={set('paid')} /><span>Paid in full<small>Leave off if only a deposit is in.</small></span></label>
          {!v.paid && <label className="field half"><span className="field-l">Deposit received ($)</span><input inputMode="decimal" value={v.deposit} onChange={set('deposit')} placeholder="5,000" /></label>}
        </div>
        {total > 0 && <p className="sale-total">Sale total: <strong>{money(total)}</strong></p>}
        {err && <p className="form-err" role="alert">{err}</p>}
        <div className="form-actions"><Btn kind="ghost" onClick={onBack}>Back</Btn><span className="spacer" /><button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : v.paid ? 'Save the sale' : 'Save the deposit'}</button></div>
      </form>
    </Modal>
  );
}

// ---------- Hold ----------
function HoldForm({ l, onClose, onBack }) {
  const { data, update, say } = useAdmin();
  const interested = new Set(data.sends.filter((s) => s.listing_id === l.id && s.interest === 'Interested').map((s) => s.buyer_id));
  const buyers = [...data.buyers].sort((a, b) => (interested.has(b.id) - interested.has(a.id)) || a.name.localeCompare(b.name));
  const inDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  const [buyer, setBuyer] = useState(buyers.find((b) => interested.has(b.id))?.id || '');
  const [until, setUntil] = useState(inDays(3));
  return (
    <Modal title="Hold for a buyer" onClose={onClose}>
      <p className="muted small">{l.name}. While it's held it shows as Pending. If no deposit comes by the date, it opens back up and the next interested buyer goes on Clay's call list.</p>
      <div className="form">
        <div className="field"><span className="field-l">Holding for</span>
          <BuyerPicker value={buyer} onChange={(id) => setBuyer(id)} /></div>
        <div className="field"><span className="field-l">Until</span>
          <div className="chips seg">{[['2 days', 2], ['3 days', 3], ['1 week', 7]].map(([t, n]) => <button key={t} type="button" className={`chip${until === inDays(n) ? ' on' : ''}`} onClick={() => setUntil(inDays(n))}>{t}</button>)}</div>
          <input type="date" value={until} onChange={(e) => setUntil(e.target.value)} style={{ marginTop: 8 }} /></div>
        <div className="form-actions"><Btn kind="ghost" onClick={onBack}>Back</Btn><span className="spacer" />
          <Btn disabled={!buyer || !until} onClick={async () => { await update('listings', l.id, { hold_buyer_id: Number(buyer), hold_until: until, status: 'Pending' }); say('Held. It opens back up on its own if no deposit comes.'); onBack(); }}>Hold it</Btn></div>
      </div>
    </Modal>
  );
}

// ---------- Send to buyers ----------
function defaultMessage(l) {
  const what = [l.name, l.price && !/contact/i.test(l.price) ? `${l.price}${l.price_unit ? ` ${l.price_unit.replace('per ', '/')}` : ''}` : '', l.location].filter(Boolean).join(', ');
  return `Hi {first}, Clay here. Just got in: ${what}.${l.herdyard_url ? ` Pics and details: ${l.herdyard_url}` : ''} Call or text me at 979-541-6703 if you want them.`;
}

function SendToBuyers({ l, onClose, onBack }) {
  const { data, say, reload } = useAdmin();
  const sentTo = new Map(data.sends.filter((s) => s.listing_id === l.id).map((s) => [s.buyer_id, s]));
  const people = useMemo(() => data.buyers
    .filter((b) => !buyerResting(b))
    .map((b) => ({ b, level: matchLevel(l, b) }))
    .sort((a, c) => ((c.level === 'Strong') - (a.level === 'Strong')) || ((!!c.level) - (!!a.level)) || (buyerRank(c.b) - buyerRank(a.b)) || a.b.name.localeCompare(c.b.name)), [data.buyers, l]);
  const [picked, setPicked] = useState(() => new Set(people.filter((p) => p.level && !sentTo.has(p.b.id)).map((p) => p.b.id)));
  const [showAll, setShowAll] = useState(false);
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState(defaultMessage(l));
  const [phoneQueue, setPhoneQueue] = useState(null); // [{b, done}]
  const [busy, setBusy] = useState('');
  const [texting, setTexting] = useState(null);
  useEffect(() => { api('/api/send-listing').then((r) => setTexting(r.texting)).catch(() => setTexting(false)); }, []);

  const shown = people.filter((p) => (showAll || q || p.level || picked.has(p.b.id)) && (!q || `${p.b.name} ${p.b.town || ''}`.toLowerCase().includes(q.toLowerCase())));
  const chosen = people.filter((p) => picked.has(p.b.id)).map((p) => p.b);
  const withPhone = chosen.filter((b) => b.phone && !b.no_texts);
  const withEmail = chosen.filter((b) => b.email);
  const toggle = (id) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const personal = (b) => msg.replace(/\{first\}/g, first(b.name));

  async function log(list, channel) {
    await api('/api/send-listing', { method: 'POST', body: { listing_id: l.id, buyer_ids: list.map((b) => b.id), channel, log_only: true } });
    await reload('sends'); await reload('buyers');
  }
  async function sendTwilio() {
    setBusy('text');
    try {
      const r = await api('/api/send-listing', { method: 'POST', body: { listing_id: l.id, buyer_ids: withPhone.map((b) => b.id), message: msg, channel: 'Text' } });
      await reload('sends'); await reload('buyers');
      say(`Texted ${r.sent} buyer${r.sent === 1 ? '' : 's'}.${r.failed ? ` ${r.failed} didn't go through.` : ''}`, !!r.failed && !r.sent);
      onBack();
    } catch (e) { say(e.message, true); setBusy(''); }
  }
  function sendEmail() {
    const subject = `Just in: ${l.name}`;
    const body = msg.replace(/\{first\}/g, 'there');
    const href = `mailto:?bcc=${encodeURIComponent(withEmail.map((b) => b.email).join(','))}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.location.href = href;
    log(withEmail, 'Email').then(() => say(`Email opened for ${withEmail.length} buyer${withEmail.length === 1 ? '' : 's'}. They're marked as sent.`));
  }

  if (phoneQueue) {
    const left = phoneQueue.filter((x) => !x.done).length;
    return (
      <Modal title="Text from your phone" onClose={onClose}>
        <p className="muted small">Tap each one. Your Messages app opens with the text ready, so just hit send. {left ? `${left} to go.` : 'All done.'}</p>
        <ul className="phone-q">
          {phoneQueue.map((x, i) => (
            <li key={x.b.id} className={x.done ? 'done' : ''}>
              <span><strong>{x.b.name}</strong><span className="muted small block">{x.b.phone}</span></span>
              <a className={`btn ${x.done ? 'btn-ghost' : 'btn-primary'} btn-sm`} href={`sms:${String(x.b.phone).replace(/[^\d+]/g, '')}?&body=${encodeURIComponent(personal(x.b))}`}
                onClick={() => { setPhoneQueue((qq) => qq.map((y, j) => (j === i ? { ...y, done: true } : y))); log([x.b], 'Text'); }}>{x.done ? 'Sent ✓' : 'Open text'}</a>
            </li>
          ))}
        </ul>
        <div className="form-actions"><span className="spacer" /><Btn onClick={onBack}>Done</Btn></div>
      </Modal>
    );
  }

  return (
    <Modal title="Send to buyers" onClose={onClose} wide>
      <p className="muted small">{l.name}. Buyers it matches are ticked. Untick anyone, or search to add others.</p>
      <div className="send-top">
        <input type="search" className="search sm" placeholder="Search all buyers…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search buyers" />
        {!showAll && !q && <button type="button" className="linkbtn" onClick={() => setShowAll(true)}>Show all buyers</button>}
      </div>
      <ul className="pick-list">
        {shown.length ? shown.map(({ b, level }) => {
          const s = sentTo.get(b.id);
          return (
            <li key={b.id}>
              <label>
                <input type="checkbox" checked={picked.has(b.id)} onChange={() => toggle(b.id)} />
                <span className="grow-1"><strong>{b.name}</strong>{Number(b.rating) ? <span className="stars"> {'★'.repeat(Number(b.rating))}</span> : null}
                  <span className="muted small block">{[b.town, b.buyer_type, b.phone ? null : 'no phone'].filter(Boolean).join(' · ') || ' '}</span></span>
                {level && <Badge kind={level === 'Strong' ? 'green' : 'amber'}>{level === 'Strong' ? 'Match' : 'Close'}</Badge>}
                {s && <Badge>Sent {shortDate(String(s.sent_at).slice(0, 10))}</Badge>}
                {b.no_texts && <Badge kind="rust">No texts</Badge>}
              </label>
            </li>
          );
        }) : <li className="muted small pad">No matching buyers yet. Tap "Show all buyers" or search to pick someone.</li>}
      </ul>
      <label className="field"><span className="field-l">Message</span>
        <textarea rows={4} value={msg} onChange={(e) => setMsg(e.target.value)} />
        <small>{'{first}'} becomes each buyer's first name. Texts from Clay's number also get "Reply STOP to opt out."</small></label>
      <div className="send-actions">
        {texting && <Btn disabled={!withPhone.length || !!busy} onClick={sendTwilio}>{busy === 'text' ? 'Sending…' : `Text ${withPhone.length} from Clay's number`}</Btn>}
        <Btn kind={texting ? 'ghost' : 'primary'} disabled={!withPhone.length} onClick={() => setPhoneQueue(withPhone.map((b) => ({ b, done: false })))}>Text from my phone ({withPhone.length})</Btn>
        <Btn kind="ghost" disabled={!withEmail.length} onClick={sendEmail}>Email ({withEmail.length})</Btn>
      </div>
      {chosen.length > withPhone.length && <p className="muted small">{chosen.length - withPhone.length} picked buyer{chosen.length - withPhone.length === 1 ? " can't" : "s can't"} get texts (no phone or asked not to).</p>}
      <div className="form-actions"><Btn kind="ghost" onClick={onBack}>Back</Btn></div>
    </Modal>
  );
}

// Everyone tied to this group of cattle: whose they were, who bought them, who sent the buyer.
function PeopleBox({ l, sale, buyers, onRecord, onMap, onDeal }) {
  const { data, update, create, say, go } = useAdmin();
  const [editing, setEditing] = useState(null); // 'seller' | 'referrer'
  const seller = data.sellers.find((x) => x.id === l.seller_id)
    || data.sellers.find((x) => data.purchases.some((p) => p.listing_id === l.id && p.seller_id === x.id));
  const buyer = sale ? buyers.get(sale.buyer_id) : null;
  const refs = data.referrals.filter((r) => r.listing_id === l.id || (sale && r.deal_id === sale.id) || (seller && r.seller_id === seller.id && !r.listing_id && r.status !== 'Paid'));
  const total = sale ? dealTotal(sale) : 0;

  async function setSeller(id) {
    await update('listings', l.id, { seller_id: id ? Number(id) : null });
    setEditing(null); say('Seller saved.');
  }
  async function addReferrer(refId) {
    const p = data.referrers.find((x) => String(x.id) === String(refId));
    if (!p) return;
    if (sale) {
      // The deal carries the referrer; the server keeps its referral (and payout) in step.
      await update('deals', sale.id, { referrer: p.name });
    } else {
      await create('referrals', { referrer_id: p.id, listing_id: l.id, buyer_id: l.hold_buyer_id || null, head: l.head || null, status: 'Waiting on sale' });
    }
    setEditing(null); say(`${p.name} linked. Their finder's fee is on the Referrals page.`);
  }

  return (
    <section className="lp-box people">
      <div className="lp-head"><h3>Who's involved</h3><Btn small kind="ghost" onClick={onMap}>See activity map</Btn></div>

      <div className="who-row">
        <span className="who-l">Seller</span>
        {editing === 'seller' ? (
          <div className="grow-1"><SellerPicker value={l.seller_id || ''} onChange={setSeller} /><button type="button" className="linkbtn muted-link small" onClick={() => setEditing(null)}>Cancel</button></div>
        ) : seller ? (
          <span className="who-v"><strong>{seller.name}</strong>{seller.phone && <> · <a href={telHref(seller.phone)}>{seller.phone}</a></>}{seller.town ? <span className="muted"> · {seller.town}</span> : null}</span>
        ) : <span className="who-v muted">Whose cattle are these?</span>}
        {editing !== 'seller' && <button type="button" className="linkbtn" onClick={() => setEditing('seller')}>{seller ? 'Change' : 'Add seller'}</button>}
      </div>

      <div className="who-row">
        <span className="who-l">Buyer</span>
        {sale ? (
          <span className="who-v">
            {buyer ? <a href={`/admin/buyers/${buyer.id}`} onClick={(e) => { e.preventDefault(); go(`/admin/buyers/${buyer.id}`); }}><strong>{buyer.name}</strong></a> : <strong className="warn-text">Buyer not set on the deal</strong>}
            <span className="muted"> · {[sale.head ? `${sale.head} hd` : '', sale.head && total ? `${money(total / sale.head)}/hd` : '', total ? money(total) : '', sale.closed_on ? shortDate(sale.closed_on) : ''].filter(Boolean).join(' · ')}</span>
            {' '}<Badge kind={sale.stage === 'Paid' ? 'green' : 'amber'}>{sale.stage}</Badge>
          </span>
        ) : <span className="who-v muted">{l.status === 'Sold' ? 'Not recorded yet' : 'Not sold yet'}</span>}
        {sale ? <button type="button" className="linkbtn" onClick={onDeal}>Open deal</button> : <button type="button" className="linkbtn" onClick={onRecord}>Record the sale</button>}
      </div>

      <div className="who-row">
        <span className="who-l">Referred by</span>
        {editing === 'referrer' ? (
          <div className="grow-1 ref-pick">
            <select autoFocus defaultValue="" onChange={(e) => addReferrer(e.target.value)}>
              <option value="">Choose the referrer…</option>
              {[...data.referrers].sort((a, b) => a.name.localeCompare(b.name)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <span className="muted small">Not listed? <button type="button" className="linkbtn" onClick={() => go('/admin/referrals')}>Add them on Referrals</button> · <button type="button" className="linkbtn muted-link" onClick={() => setEditing(null)}>Cancel</button></span>
          </div>
        ) : refs.length ? (
          <span className="who-v">{refs.map((r, i) => { const p = data.referrers.find((x) => x.id === r.referrer_id); return (
            <span key={r.id} className="block"><strong>{p?.name || 'Referrer'}</strong><span className="muted"> · {r.seller_id ? 'sent the seller' : 'sent the buyer'} · {money(referralPayout({ ...r, head: r.head || l.head }))} {r.status === 'Paid' ? 'paid' : r.status === 'To pay' ? 'to pay' : 'when the sale is paid'}</span></span>
          ); })}</span>
        ) : <span className="who-v muted">Nobody (no finder's fee)</span>}
        {editing !== 'referrer' && (refs.length
          ? <button type="button" className="linkbtn" onClick={() => go('/admin/referrals')}>Open Referrals</button>
          : <button type="button" className="linkbtn" onClick={() => setEditing('referrer')}>Add referrer</button>)}
      </div>
    </section>
  );
}

// Marketing on this listing: every expense (where, who, how much) and what Clay keeps after it.
function MarketingBox({ l, sale, onAdd }) {
  const { data } = useAdmin();
  const rows = data.spend.filter((x) => x.listing_id === l.id).sort((a, b) => String(b.spent_on).localeCompare(String(a.spent_on)));
  const total = rows.reduce((a, x) => a + (Number(x.amount) || 0), 0);
  const made = sale ? dealProfit(sale, data) : null;
  return (
    <section className="lp-box">
      <div className="lp-head"><h3>Marketing</h3><Btn small kind="ghost" onClick={onAdd}>+ Add spend</Btn></div>
      {rows.length ? (
        <>
          <ul className="mk-list">
            {rows.map((x) => (
              <li key={x.id}>
                <span className="mk-what"><strong>{x.vendor || x.platform || 'Marketing'}</strong>{x.note ? <span className="muted"> · {x.note}</span> : null}</span>
                <span className="muted small">{dateRange(x.spent_on, x.ends_on)}</span>
                <span className="mk-amt">{money(x.amount, true)}</span>
              </li>
            ))}
          </ul>
          <p className="mk-total">Spent <strong>{money(total, true)}</strong>{made !== null ? <> · Clay kept <strong>{money(made)}</strong> after the finder's fee and marketing</> : null}</p>
        </>
      ) : <p className="muted small">Nothing spent on this one yet. Log boosted posts, photo shoots and printing here.</p>}
    </section>
  );
}

function SpendForm({ l, onClose }) {
  const { data, create, say } = useAdmin();
  return (
    <Modal title={`Marketing for ${l.name}`} onClose={onClose}>
      <RecordForm fields={spendFields(data.listings, data.spend, { withListing: false })} initial={{ spent_on: today() }} onCancel={onClose} submitLabel="Save spend"
        onSubmit={async (v) => { await create('spend', { ...v, platform: v.vendor, listing_id: l.id }); say(`${money(v.amount, true)} logged for ${l.name}.`); onClose(); }} />
    </Modal>
  );
}
