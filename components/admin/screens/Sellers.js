'use client';
import { useState } from 'react';
import { useAdmin, byId, monthStart } from '../store';
import { PageHead, Stat, Card, Table, TwoLine, Badge, Btn, Empty, Modal, RecordForm, money, shortDate, today, copyText } from '../ui';
import { SELLER_FIELDS, purchaseFields } from '../forms';

export default function Sellers() {
  const { data, create, update, remove, say } = useAdmin();
  const [sellerEdit, setSellerEdit] = useState(null);
  const [purchaseEdit, setPurchaseEdit] = useState(null);
  const sellers = byId(data.sellers);
  const P = data.purchases;
  const owed = P.filter((p) => !p.seller_paid);
  const ms = monthStart();
  const paidMonth = P.filter((p) => p.seller_paid && p.paid_on && String(p.paid_on).slice(0, 10) >= ms);
  const boughtMonth = P.filter((p) => p.bought_on && String(p.bought_on).slice(0, 10) >= ms);
  const nextDue = owed.map((p) => p.due_on).filter(Boolean).sort()[0];
  const listings = byId(data.listings);

  async function copyLink() {
    const ok = await copyText(`${location.origin}/sell`);
    say(ok ? 'Seller form link copied. Text it to anyone with cattle to sell.' : 'Could not copy.', !ok);
  }

  return (
    <>
      <PageHead title="Sellers" sub="Who Clay buys from, what he paid, and whether they have been paid."
        actions={<>
          <Btn kind="ghost" onClick={copyLink}>Copy seller form link</Btn>
          <Btn kind="ghost" onClick={() => setSellerEdit({})}>+ Add a seller</Btn>
          <Btn onClick={() => setPurchaseEdit({})} disabled={!data.sellers.length}>+ Record a purchase</Btn>
        </>} />

      <section className="stats3">
        <Stat label="Owed to sellers" value={money(owed.reduce((a, p) => a + (Number(p.cost) || 0), 0))} sub={owed.length ? `${new Set(owed.map((p) => p.seller_id)).size} seller(s)${nextDue ? ` · next due ${shortDate(nextDue)}` : ''}` : 'all paid'} tone={owed.length ? 'rust' : undefined} />
        <Stat label="Paid this month" value={money(paidMonth.reduce((a, p) => a + (Number(p.cost) || 0), 0))} sub={`${paidMonth.length} payment(s)`} />
        <Stat label="Bought this month" value={`${boughtMonth.reduce((a, p) => a + (Number(p.head) || 0), 0)} hd`} sub={`${boughtMonth.length} group(s)`} />
      </section>

      <Card pad={false} title="Seller records" right={<span className="muted small">Click a row to edit</span>}>
        <Table minWidth={860} rows={P} onRow={(p) => setPurchaseEdit(p)}
          empty={<Empty title={data.sellers.length ? 'No purchases recorded yet.' : 'No sellers yet.'} action={<Btn onClick={() => (data.sellers.length ? setPurchaseEdit({}) : setSellerEdit({}))}>{data.sellers.length ? '+ Record a purchase' : '+ Add a seller'}</Btn>}>Record what Clay buys so it ties to the sale later.</Empty>}
          cols={[
            { key: 's', label: 'Seller', w: '17%', render: (p) => { const s = sellers.get(p.seller_id); return <TwoLine main={s ? <button type="button" className="linkbtn ink" onClick={() => setSellerEdit(s)}>{s.name}</button> : '—'} sub={s?.town} />; } },
            { key: 'description', label: 'Cattle bought', w: '25%', render: (p) => <TwoLine main={p.description} sub={p.listing_id ? `Listed as ${listings.get(p.listing_id)?.name || 'a listing'}` : null} /> },
            { key: 'head', label: 'Head', w: '7%' },
            { key: 'cost', label: 'Clay paid', w: '12%', render: (p) => money(p.cost) },
            { key: 'bought_on', label: 'Bought', w: '10%', render: (p) => shortDate(p.bought_on) },
            { key: 'paid', label: 'Seller paid', w: '15%', render: (p) => (p.seller_paid ? <Badge kind="green">Paid {shortDate(p.paid_on)}</Badge> : <Badge kind="rust">{p.due_on ? `Due ${shortDate(p.due_on)}` : 'Not paid'}</Badge>) },
            { key: 'a', label: '', w: '14%', render: (p) => (!p.seller_paid ? <Btn small kind="ghost" onClick={async () => { await update('purchases', p.id, { seller_paid: true, paid_on: today() }); say('Marked the seller as paid.'); }}>Mark paid</Btn> : null) },
          ]} />
      </Card>

      {data.sellers.length > 0 && (
        <Card title="All sellers">
          <div className="tagrow">{data.sellers.map((s) => <button key={s.id} type="button" className="tag tag-btn" onClick={() => setSellerEdit(s)}>{s.name}{s.town ? ` · ${s.town}` : ''}</button>)}</div>
        </Card>
      )}

      {sellerEdit && (
        <Modal title={sellerEdit.id ? 'Edit seller' : 'Add a seller'} onClose={() => setSellerEdit(null)}>
          <RecordForm fields={SELLER_FIELDS} initial={sellerEdit} onCancel={() => setSellerEdit(null)} submitLabel="Save seller"
            danger={sellerEdit.id ? <Btn kind="danger" onClick={async () => { if (confirm('Delete this seller? Their purchases stay.')) { await remove('sellers', sellerEdit.id); setSellerEdit(null); } }}>Delete</Btn> : null}
            onSubmit={async (v) => { if (sellerEdit.id) await update('sellers', sellerEdit.id, v); else await create('sellers', v); say('Seller saved.'); setSellerEdit(null); }} />
        </Modal>
      )}
      {purchaseEdit && (
        <Modal title={purchaseEdit.id ? 'Edit purchase' : 'Record a purchase'} onClose={() => setPurchaseEdit(null)} wide>
          <RecordForm fields={[...purchaseFields(data.sellers, data.listings), { k: 'paid_on', label: 'Paid on', type: 'date', half: true }]} initial={purchaseEdit.id ? purchaseEdit : { bought_on: today() }} onCancel={() => setPurchaseEdit(null)} submitLabel="Save purchase"
            danger={purchaseEdit.id ? <Btn kind="danger" onClick={async () => { if (confirm('Delete this purchase?')) { await remove('purchases', purchaseEdit.id); setPurchaseEdit(null); } }}>Delete</Btn> : null}
            onSubmit={async (v) => { if (purchaseEdit.id) await update('purchases', purchaseEdit.id, v); else await create('purchases', v); say('Purchase saved.'); setPurchaseEdit(null); }} />
        </Modal>
      )}
    </>
  );
}
