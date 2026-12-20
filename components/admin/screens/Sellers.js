'use client';
import { useState } from 'react';
import { useAdmin, byId, monthStart, dealTotal } from '../store';
import { PageHead, Stat, Card, Table, TwoLine, Badge, Btn, Empty, Modal, RecordForm, money, shortDate, today, copyText, ago, telHref, RemoveLink, ask } from '../ui';
import { HY_MANAGE } from '../shared';
import { SELLER_FIELDS, purchaseFields } from '../forms';

// What each seller is owed: the sale total minus Clay's commission. A payment is kept as a
// "purchases" record on the listing, which is also how the Pipeline knows the seller is paid.
export function usualCommission(settings, head, total) {
  const t = settings?.deal_terms || {};
  const ph = Number(t.commission_per_head) || 0; const pct = Number(t.commission_pct) || 0;
  return ph ? ph * (Number(head) || 0) : pct ? Math.round((total || 0) * pct) / 100 : 0;
}

export function sellerPayouts(data, settings) {
  const rows = [];
  const seen = new Set();
  for (const d of data.deals) {
    const l = data.listings.find((x) => x.id === d.listing_id);
    const sellerId = l?.seller_id || data.pipeline.find((c) => c.listing_id === l?.id)?.seller_id;
    if (!l || !sellerId) continue;
    const total = dealTotal(d) || 0;
    const own = d.commission !== null && d.commission !== undefined && d.commission !== '';
    const commission = own ? Number(d.commission) || 0 : usualCommission(settings, d.head, total);
    const rec = data.purchases.find((p) => p.listing_id === l.id);
    if (rec) seen.add(rec.id);
    rows.push({ key: `d${d.id}`, deal: d, listing: l, sellerId, total, commission, usual: !own, owed: rec ? Number(rec.cost) || total - commission : total - commission, rec, paid: !!rec?.seller_paid, paidOn: rec?.paid_on });
  }
  for (const p of data.purchases) {
    if (seen.has(p.id)) continue;
    rows.push({ key: `p${p.id}`, deal: null, listing: data.listings.find((x) => x.id === p.listing_id) || null, sellerId: p.seller_id, total: null, commission: null, owed: Number(p.cost) || 0, rec: p, paid: !!p.seller_paid, paidOn: p.paid_on, label: p.description });
  }
  return rows;
}

// "Pay the seller": amount (sale minus commission), date and check number.
export function PaySeller({ row, onClose, onPaid }) {
  const { data, create, update, say } = useAdmin();
  const seller = data.sellers.find((x) => x.id === row.sellerId);
  const [amount, setAmount] = useState(String(Math.round(row.owed * 100) / 100));
  const [paidOn, setPaidOn] = useState(today());
  const [check, setCheck] = useState('');
  async function save() {
    const cost = Number(String(amount).replace(/[$,]/g, '')) || 0;
    const body = { seller_paid: true, paid_on: paidOn || today(), cost, notes: check ? `Check #${check}` : (row.rec?.notes || null) };
    if (row.rec) await update('purchases', row.rec.id, body);
    else await create('purchases', { ...body, seller_id: row.sellerId, listing_id: row.listing?.id || null, description: row.listing?.name || 'Cattle', head: row.deal?.head || row.listing?.head || null, bought_on: paidOn || today() });
    say(`Marked ${seller?.name || 'the seller'} paid ${money(cost)}.`); onPaid?.(); onClose();
  }
  return (
    <Modal title={`Pay ${seller?.name || 'the seller'}`} onClose={onClose}>
      <p className="muted small">{row.listing?.name || row.label}</p>
      {row.total ? <p className="sale-total">Sold for <strong>{money(row.total)}</strong> − Clay's commission <strong>{money(row.commission)}</strong> = <strong>{money(row.total - row.commission)}</strong></p> : null}
      {row.deal && row.usual && row.commission > 0 && <p className="note">This sale has no commission of its own, so Clay's usual rate is used. Change the amount if this one was different.</p>}
      {row.deal && !row.commission && <p className="note">Clay's commission isn't set on this sale, so the amount below is the full sale. Take his commission out before paying.</p>}
      <div className="form-grid">
        <label className="field half"><span className="field-l">Amount paid to the seller</span><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
        <label className="field half"><span className="field-l">Paid on</span><input type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} /></label>
        <label className="field half"><span className="field-l">Check # (optional)</span><input value={check} onChange={(e) => setCheck(e.target.value)} /></label>
      </div>
      <div className="form-actions"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><Btn onClick={save}>Mark paid</Btn></div>
    </Modal>
  );
}

export default function Sellers() {
  const { data, settings, create, update, remove, say, go } = useAdmin();
  const [sellerEdit, setSellerEdit] = useState(null);
  const [purchaseEdit, setPurchaseEdit] = useState(null);
  const [paying, setPaying] = useState(null);
  const [show, setShow] = useState('Owed');
  const sellers = byId(data.sellers);
  const rows = sellerPayouts(data, settings);
  const owed = rows.filter((r) => !r.paid);
  const ms = monthStart();
  const paidMonth = rows.filter((r) => r.paid && r.paidOn && String(r.paidOn).slice(0, 10) >= ms);
  const sellingNow = data.listings.filter((l) => l.seller_id && l.status !== 'Sold' && !l.hy_removed);
  const shown = rows.filter((r) => show === 'All' || (show === 'Owed' ? !r.paid : r.paid));
  const newSellerLeads = data.leads.filter((l) => l.kind === 'Seller' && l.status === 'New').length;

  async function copyLink() {
    const ok = await copyText(`${location.origin}/sell`);
    say(ok ? 'Seller form link copied. Text it to anyone with cattle to sell.' : 'Could not copy.', !ok);
  }

  return (
    <>
      <PageHead title="Sellers" sub="Clay's seller clients: their cattle, what sold, and what they're owed."
        actions={<>
          <Btn kind="ghost" onClick={copyLink}>Copy seller form link</Btn>
          <Btn onClick={() => setSellerEdit({})}>+ Add a seller</Btn>
        </>} />

      {newSellerLeads > 0 && (
        <p className="note">{newSellerLeads} new seller lead{newSellerLeads > 1 ? 's' : ''} from the website. <a href="/admin/pipeline">They're on the Pipeline</a>, in the first column.</p>
      )}

      <section className="stats3">
        <Stat label="Owed to sellers" value={money(owed.reduce((a, r) => a + r.owed, 0))} sub={owed.length ? `${new Set(owed.map((r) => r.sellerId)).size} seller(s) · sale minus commission` : 'all paid'} tone={owed.length ? 'rust' : undefined} />
        <Stat label="Paid this month" value={money(paidMonth.reduce((a, r) => a + r.owed, 0))} sub={`${paidMonth.length} payment(s)`} />
        <Stat label="Selling now" value={sellingNow.length} sub={`group${sellingNow.length === 1 ? '' : 's'} listed for sellers`} />
      </section>

      <Card pad={false} title="Seller payouts" right={<div className="chips">{['Owed', 'Paid', 'All'].map((k) => <button key={k} type="button" className={`chip${show === k ? ' on' : ''}`} aria-pressed={show === k} onClick={() => setShow(k)}>{k}</button>)}</div>}>
        <Table minWidth={860} rows={shown} onRow={(r) => (r.paid ? r.rec && setPurchaseEdit(r.rec) : setPaying(r))}
          empty={<Empty title={show === 'Owed' ? 'Nobody is owed right now.' : 'Nothing here yet.'}>When a seller's cattle sell, what they're owed shows up here.</Empty>}
          cols={[
            { key: 's', label: 'Seller', w: '18%', render: (r) => { const x = sellers.get(r.sellerId); return <TwoLine main={x?.name || '—'} sub={x?.town} />; } },
            { key: 'c', label: 'Cattle', w: '26%', render: (r) => <TwoLine main={r.listing?.name || r.label || '—'} sub={r.deal ? `Sold ${shortDate(r.deal.closed_on || r.deal.created_at)}` : null} /> },
            { key: 't', label: 'Sold for', w: '12%', render: (r) => (r.total ? money(r.total) : '—') },
            { key: 'm', label: 'Commission', w: '11%', render: (r) => (r.deal ? (r.commission ? <TwoLine main={money(r.commission)} sub={r.usual ? 'usual rate' : null} /> : <span className="warn-text small">Not set</span>) : '—') },
            { key: 'o', label: 'Seller gets', w: '12%', render: (r) => <strong>{money(r.owed)}</strong> },
            { key: 'st', label: '', w: '21%', render: (r) => (r.paid
              ? <Badge kind="green">Paid {shortDate(r.paidOn)}</Badge>
              : <span className="btn-row"><Btn small kind={r.deal?.stage === 'Paid' ? 'primary' : 'ghost'} onClick={(e) => { e.stopPropagation(); setPaying(r); }}>Pay seller</Btn>{r.deal && r.deal.stage !== 'Paid' && <span className="muted small">Buyer hasn't paid</span>}</span>) },
          ]} />
      </Card>

      {data.sellers.length > 0 && (
        <Card pad={false} title="All sellers" right={<span className="muted small">Tap a seller to edit</span>}>
          <Table minWidth={620} rows={[...data.sellers].sort((a, b) => a.name.localeCompare(b.name))} onRow={(x) => setSellerEdit(x)}
            cols={[
              { key: 'name', label: 'Seller', w: '30%', render: (x) => <TwoLine main={x.name} sub={x.town} /> },
              { key: 'phone', label: 'Phone', w: '20%', render: (x) => (x.phone ? <a href={telHref(x.phone)} onClick={(e) => e.stopPropagation()}>{x.phone}</a> : '—') },
              { key: 'sell_months', label: 'Usually sells', w: '25%', render: (x) => x.sell_months || <span className="muted small">Not set</span> },
              { key: 'l', label: 'Their listings', w: '19%', render: (x) => { const ls = data.listings.filter((l) => l.seller_id === x.id); return ls.length ? <TwoLine main={`${ls.length} listing${ls.length > 1 ? 's' : ''}`} sub={ls.slice(0, 2).map((l) => l.name).join(', ')} /> : <span className="muted small">None yet</span>; } },
              { key: 'rm', label: '', w: '6%', render: (x) => <RemoveLink confirmText={`Remove ${x.name} as a seller? Their listings and payment records stay, without a seller name. This can't be undone.`} onRemove={async () => { await remove('sellers', x.id); say(`${x.name} removed.`); }} /> },
            ]} />
        </Card>
      )}

      {paying && <PaySeller row={paying} onClose={() => setPaying(null)} />}
      {sellerEdit && (
        <Modal title={sellerEdit.id ? 'Edit seller' : 'Add a seller'} onClose={() => setSellerEdit(null)}>
          <RecordForm fields={SELLER_FIELDS} initial={sellerEdit} onCancel={() => setSellerEdit(null)} submitLabel="Save seller"
            danger={sellerEdit.id ? <Btn kind="danger" onClick={async () => { if ((await ask(`Remove ${sellerEdit.name} as a seller? Their listings and payment records stay, without a seller name. This can't be undone.`))) { await remove('sellers', sellerEdit.id); say(`${sellerEdit.name} removed.`); setSellerEdit(null); } }}>Remove seller</Btn> : null}
            onSubmit={async (v) => {
              if (sellerEdit.id) { await update('sellers', sellerEdit.id, v); say('Seller saved.'); }
              else { const s2 = await create('sellers', v); await create('pipeline', { seller_id: s2.id, stage: 'agreement' }); say(`${s2.name} added. Their cattle are on the Pipeline at Agreement signed.`); }
              setSellerEdit(null);
            }} />
        </Modal>
      )}
      {purchaseEdit && (
        <Modal title={purchaseEdit.id ? 'Edit payment' : 'Record a payment'} onClose={() => setPurchaseEdit(null)} wide>
          <RecordForm fields={[...purchaseFields(data.sellers, data.listings), { k: 'paid_on', label: 'Paid on', type: 'date', half: true }]} initial={purchaseEdit.id ? purchaseEdit : { bought_on: today() }} onCancel={() => setPurchaseEdit(null)} submitLabel="Save"
            danger={purchaseEdit.id ? <Btn kind="danger" onClick={async () => { if ((await ask('Delete this payment record?'))) { await remove('purchases', purchaseEdit.id); setPurchaseEdit(null); } }}>Delete</Btn> : null}
            onSubmit={async (v) => { if (purchaseEdit.id) await update('purchases', purchaseEdit.id, v); else await create('purchases', v); say('Saved.'); setPurchaseEdit(null); }} />
        </Modal>
      )}
    </>
  );
}
