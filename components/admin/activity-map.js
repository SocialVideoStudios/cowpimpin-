'use client';
// Activity map: one group of cattle in the middle, and everyone it touched around it:
// seller, buyer, the people who referred them, the trucker and Clay. Dashed = hasn't happened yet.
import { useEffect, useState } from 'react';
import { useAdmin, dealTotal, referralPayout } from './store';
import { Modal, money, shortDate } from './ui';
import { listingSale } from './listing-panel';

const NH = 84;
let NW = 186;
let VW = 1000; // drawing width, so labels stay inside it
const TONE = {
  cattle: { fill: '#2A1C12', stroke: '#2A1C12', ink: '#fff', sub: '#E8D9C6' },
  seller: { fill: '#F6EEE2', stroke: '#7A5A2E', ink: '#2A1C12', sub: '#6B5A48' },
  buyer: { fill: '#FBEFE6', stroke: '#B4532A', ink: '#2A1C12', sub: '#6B5A48' },
  ref: { fill: '#EEF5EE', stroke: '#2F6B3A', ink: '#2A1C12', sub: '#4E6B52' },
  truck: { fill: '#E9F0F8', stroke: '#24518A', ink: '#2A1C12', sub: '#4E6178' },
  clay: { fill: '#F1EAF7', stroke: '#5B3489', ink: '#2A1C12', sub: '#62507A' },
};

function Node({ x, y, tone, role, name, sub, pending }) {
  const t = TONE[tone];
  return (
    <g transform={`translate(${x - NW / 2},${y - NH / 2})`}>
      <rect width={NW} height={NH} rx="14" fill={pending ? '#fff' : t.fill} stroke={pending ? '#C9BEAF' : t.stroke} strokeWidth="1.6" strokeDasharray={pending ? '6 5' : undefined} />
      <text x="16" y="24" fontSize="10.5" fontWeight="800" letterSpacing="1.4" fill={pending ? '#9C8F80' : t.sub}>{role.toUpperCase()}</text>
      <text x="16" y="47" fontSize="15" fontWeight="700" fill={pending ? '#9C8F80' : t.ink}>{clip(name, Math.floor((NW - 30) / 8.4))}</text>
      {sub && <text x="16" y="68" fontSize="12" fill={pending ? '#B1A595' : t.sub}>{clip(sub, Math.floor((NW - 28) / 6.6))}</text>}
    </g>
  );
}
function Edge({ a, b, label, pending, bend }) {
  // bend: route around the boxes at this x (used in the phone layout).
  const pts = bend !== undefined ? [a, [bend, a[1]], [bend, b[1]], b] : [a, b];
  const mx = bend !== undefined ? bend : (a[0] + b[0]) / 2; const my = (a[1] + b[1]) / 2;
  const w = Math.max(44, label ? label.length * 6.4 + 18 : 0);
  return (
    <g>
      <polyline points={pts.map((q) => q.join(',')).join(' ')} fill="none" stroke={pending ? '#D3C9BB' : '#8A7B6E'} strokeWidth="1.8" strokeDasharray={pending ? '5 5' : undefined} markerEnd="url(#am-arrow)" />
      {label && <g transform={`translate(${Math.min(Math.max(mx - w / 2, 4), VW - w - 4)},${my - 12})`}><rect width={w} height="24" rx="12" fill="#fff" stroke={pending ? '#E2D9CC' : '#D3C9BB'} /><text x={w / 2} y="16" fontSize="11.5" fontWeight="600" textAnchor="middle" fill={pending ? '#9C8F80' : '#4A3B2E'}>{label}</text></g>}
    </g>
  );
}
const clip = (s, n) => { s = String(s || ''); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };
// Shorten a line so it starts and ends at the box edges, not the centers.
function trim(a, b) {
  const dx = b[0] - a[0]; const dy = b[1] - a[1];
  const k = (p) => { const tx = dx ? (NW / 2 + 6) / Math.abs(dx) : Infinity; const ty = dy ? (NH / 2 + 6) / Math.abs(dy) : Infinity; return Math.min(tx, ty) * p; };
  const s = k(1);
  return [[a[0] + dx * s, a[1] + dy * s], [b[0] - dx * s, b[1] - dy * s]];
}

export function activityOf(listing, data) {
  const l = listing;
  const sale = listingSale(l, data);
  const card = data.pipeline.find((c) => c.listing_id === l.id);
  const lead = card?.lead_id ? data.leads.find((x) => x.id === card.lead_id) : null;
  const seller = data.sellers.find((x) => x.id === (l.seller_id || card?.seller_id));
  const buyer = sale ? data.buyers.find((x) => x.id === sale.buyer_id) : null;
  const loads = sale ? data.loads.filter((x) => x.deal_id === sale.id) : [];
  const payout = data.purchases.find((p) => p.listing_id === l.id);
  const refs = data.referrals.filter((r) => r.listing_id === l.id || (sale && r.deal_id === sale.id) || (seller && r.seller_id === seller.id && !r.listing_id));
  const refName = (r) => data.referrers.find((p) => p.id === r.referrer_id)?.name || 'Referrer';
  const sellerRef = refs.find((r) => r.seller_id && !r.deal_id);
  const buyerRef = refs.find((r) => !(r.seller_id && !r.deal_id));
  const total = sale ? dealTotal(sale) : 0;

  const events = [];
  const ev = (when, what, who) => when && events.push({ when: String(when).slice(0, 10), what, who });
  if (lead) ev(lead.created_at, `${lead.name} reached out to sell`, lead.source || 'Website');
  ev(l.created_at, 'Listed in HerdYard', l.lot ? `Lot ${l.lot}` : '');
  for (const x of data.spend.filter((y) => y.listing_id === l.id)) ev(x.spent_on, `Marketing with ${x.vendor || x.platform || 'a vendor'}${x.note ? `: ${x.note.toLowerCase()}` : ''}`, money(x.amount, true));
  if (sale) ev(sale.created_at, `Sold to ${buyer?.name || 'a buyer'}`, total ? money(total) : '');
  if (sale?.deposit_paid) ev(sale.deposit_due || sale.created_at, 'Deposit in', sale.deposit ? money(sale.deposit) : '');
  if (sale?.stage === 'Paid') ev(sale.closed_on, 'Buyer paid', total ? money(total) : '');
  for (const x of loads) ev(x.pickup_date, x.status === 'Delivered' ? 'Hauled and delivered' : 'Load scheduled', x.trucker || '');
  if (payout?.seller_paid) ev(payout.paid_on, `${seller?.name || 'Seller'} paid`, money(payout.cost));
  for (const r of refs) if (r.status === 'Paid') ev(r.paid_on, `${refName(r)} paid finder's fee`, money(referralPayout(r)));
  events.sort((a, b) => a.when.localeCompare(b.when));
  return { sale, seller, buyer, loads, payout, sellerRef, buyerRef, refName, total, events, lead };
}

function usePortrait() {
  const [p, setP] = useState(false);
  useEffect(() => { const q = window.matchMedia('(max-width: 700px)'); const f = () => setP(q.matches); f(); q.addEventListener('change', f); return () => q.removeEventListener('change', f); }, []);
  return p;
}

export default function ActivityMap({ listing, onClose }) {
  const { data } = useAdmin();
  const portrait = usePortrait();
  const a = activityOf(listing, data);
  const load = a.loads[0];
  const delivered = load && load.status === 'Delivered';
  const commission = Number(a.sale?.commission) || 0;
  NW = portrait ? 200 : 186;
  const W = portrait ? 400 : 1000; const H = portrait ? 990 : 500;
  VW = W;
  const P = portrait
    ? { sref: [200, 60], seller: [200, 200], cattle: [200, 350], truck: [200, 500], buyer: [200, 650], bref: [200, 790], clay: [200, 930] }
    : { seller: [140, 250], cattle: [500, 250], buyer: [860, 250], sref: [140, 80], bref: [860, 80], truck: [680, 420], clay: [320, 420] };
  const E = (k1, k2) => trim(P[k1], P[k2]);
  const side = (k, dir) => [P[k][0] + dir * (NW / 2 + 2), P[k][1]];
  const saleLabel = a.sale ? `${money(a.total)}${a.sale.stage === 'Paid' ? ' · paid' : ''}` : 'not sold';
  const sellerLabel = a.seller ? (a.payout?.seller_paid ? `paid ${money(a.payout.cost)}` : 'consigned') : 'seller?';
  return (
    <Modal title="Activity map" onClose={onClose} wide>
      <p className="muted small">{listing.name}{listing.lot ? ` · Lot ${listing.lot}` : ''}. Solid lines happened. Dashed ones haven't yet.</p>
      <div className="am-wrap">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Who was involved with ${listing.name}`} className="am-svg" fontFamily="inherit">
          <defs><marker id="am-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#8A7B6E" /></marker></defs>
          {a.sellerRef && <Edge a={E('sref', 'seller')[0]} b={E('sref', 'seller')[1]} label={`sent · ${money(referralPayout({ ...a.sellerRef, head: a.sellerRef.head || listing.head }))}`} pending={a.sellerRef.status !== 'Paid'} />}
          {a.buyerRef && <Edge a={E('bref', 'buyer')[0]} b={E('bref', 'buyer')[1]} label={`sent · ${money(referralPayout({ ...a.buyerRef, head: a.buyerRef.head || a.sale?.head || listing.head }))}`} pending={a.buyerRef.status !== 'Paid'} />}
          <Edge a={E('seller', 'cattle')[0]} b={E('seller', 'cattle')[1]} label={sellerLabel} pending={!a.seller} />
          {portrait
            ? <Edge a={side('cattle', -1)} b={side('buyer', -1)} bend={30} label={saleLabel} pending={!a.sale || a.sale.stage !== 'Paid'} />
            : <Edge a={E('cattle', 'buyer')[0]} b={E('cattle', 'buyer')[1]} label={saleLabel} pending={!a.sale || a.sale.stage !== 'Paid'} />}
          <Edge a={E('cattle', 'truck')[0]} b={E('cattle', 'truck')[1]} label={load?.pickup_date ? shortDate(load.pickup_date) : ''} pending={!load} />
          <Edge a={E('truck', 'buyer')[0]} b={E('truck', 'buyer')[1]} label={delivered ? 'delivered' : ''} pending={!delivered} />
          {portrait
            ? <Edge a={side('cattle', 1)} b={side('clay', 1)} bend={370} label={commission ? money(commission) : ''} pending={!commission} />
            : <Edge a={E('cattle', 'clay')[0]} b={E('cattle', 'clay')[1]} label={commission ? money(commission) : ''} pending={!commission} />}

          {a.sellerRef && <Node x={P.sref[0]} y={P.sref[1]} tone="ref" role="Referred the seller" name={a.refName(a.sellerRef)} sub={a.sellerRef.status === 'Paid' ? `Fee paid ${shortDate(a.sellerRef.paid_on)}` : 'Fee not paid yet'} pending={a.sellerRef.status !== 'Paid'} />}
          {a.buyerRef && <Node x={P.bref[0]} y={P.bref[1]} tone="ref" role="Referred the buyer" name={a.refName(a.buyerRef)} sub={a.buyerRef.status === 'Paid' ? `Fee paid ${shortDate(a.buyerRef.paid_on)}` : 'Fee not paid yet'} pending={a.buyerRef.status !== 'Paid'} />}
          <Node x={P.seller[0]} y={P.seller[1]} tone="seller" role="Seller" name={a.seller?.name || 'Not set'} sub={a.seller ? (a.payout?.seller_paid ? 'Paid' : a.sale ? 'Owed their money' : a.seller.town || '') : 'Add on the listing'} pending={!a.seller} />
          <Node x={P.cattle[0]} y={P.cattle[1]} tone="cattle" role="Cattle" name={listing.name} sub={[listing.head ? `${listing.head} hd` : '', listing.status].filter(Boolean).join(' · ')} />
          <Node x={P.buyer[0]} y={P.buyer[1]} tone="buyer" role="Buyer" name={a.buyer?.name || 'No buyer yet'} sub={a.sale ? (a.sale.stage === 'Paid' ? `Paid ${shortDate(a.sale.closed_on)}` : a.sale.deposit_paid ? 'Deposit in' : 'Committed') : ''} pending={!a.sale} />
          <Node x={P.truck[0]} y={P.truck[1]} tone="truck" role="Trucking" name={load?.trucker || (load ? 'Trucker TBD' : 'Not scheduled')} sub={load ? [load.route_from, load.route_to].filter(Boolean).join(' → ') : ''} pending={!load} />
          <Node x={P.clay[0]} y={P.clay[1]} tone="clay" role="Clay (broker)" name={commission ? `${money(commission)} commission` : 'Commission'} sub={commission ? '' : 'Not set on the sale'} pending={!commission} />
        </svg>
      </div>
      <h3 className="am-h">What happened</h3>
      {a.events.length ? (
        <ol className="am-time">
          {a.events.map((e, i) => <li key={i}><span className="am-when">{shortDate(e.when)}</span><span className="am-what">{e.what}</span>{e.who && <span className="muted small">{e.who}</span>}</li>)}
        </ol>
      ) : <p className="muted small">Nothing recorded yet.</p>}
    </Modal>
  );
}
