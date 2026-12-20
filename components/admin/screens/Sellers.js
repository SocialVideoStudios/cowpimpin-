'use client';
import { useState } from 'react';
import { useAdmin, byId, monthStart } from '../store';
import { PageHead, Stat, Card, Table, TwoLine, Badge, Btn, Empty, Modal, RecordForm, money, shortDate, today, copyText, ago, telHref } from '../ui';
import { HY_MANAGE } from '../shared';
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
  const subs = data.submissions.filter((x) => x.status === 'New');
  const sellerFor = (x) => data.sellers.find((p) => (x.phone && String(p.phone || '').replace(/\D/g, '').slice(-10) === String(x.phone).replace(/\D/g, '').slice(-10)) || p.name.trim().toLowerCase() === String(x.name || '').trim().toLowerCase());
  async function addSeller(x) {
    let sl = sellerFor(x);
    if (!sl) sl = await create('sellers', { name: x.name, phone: x.phone, email: x.email, town: x.location, notes: [x.head ? `${x.head} ${x.kind || 'head'}` : x.kind, x.weight ? `~${x.weight}` : '', x.notes].filter(Boolean).join(', ') });
    await update('submissions', x.id, { status: 'Seller added' });
    say(`${sl.name} is in your sellers. List the cattle in HerdYard when you're ready.`);
  }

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
          <Btn onClick={() => setPurchaseEdit({})}>+ Record a purchase</Btn>
        </>} />

      {subs.length > 0 && (
        <Card title="From the seller form" right={<Badge kind="rust">{subs.length} new</Badge>}>
          <p className="muted small">People who filled out the seller form on the website. They're already in your sellers list. Call them, then mark it done.</p>
          <ul className="list flush">
            {subs.map((x) => (
              <li key={x.id} className="list-item">
                <div className="li-top"><strong>{x.name}</strong><span className="muted small">{ago(x.created_at)}</span></div>
                <span className="small">{[x.head ? `${x.head} head` : '', x.kind, x.weight ? `about ${x.weight}` : '', x.location].filter(Boolean).join(' · ') || 'Cattle'}</span>
                {x.notes && <span className="muted small">{x.notes}</span>}
                <div className="li-acts">
                  {x.phone && <a className="btn btn-primary btn-sm" href={telHref(x.phone)}>Call {x.name.split(' ')[0]}</a>}
                  {sellerFor(x) ? <Btn small kind="ghost" onClick={async () => { await update('submissions', x.id, { status: 'Seller added' }); say('Done.'); }}>Called: mark done</Btn> : <Btn small kind="ghost" onClick={() => addSeller(x)}>Add as seller</Btn>}
                  <a className="btn btn-ghost btn-sm" href={HY_MANAGE} target="_blank" rel="noopener noreferrer">List in HerdYard ↗</a>
                  <button type="button" className="linkbtn muted-link" onClick={async () => { await update('submissions', x.id, { status: 'Passed' }); say('Passed.'); }}>Pass</button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <section className="stats3">
        <Stat label="Owed to sellers" value={money(owed.reduce((a, p) => a + (Number(p.cost) || 0), 0))} sub={owed.length ? `${new Set(owed.map((p) => p.seller_id)).size} seller(s)${nextDue ? ` · next due ${shortDate(nextDue)}` : ''}` : 'all paid'} tone={owed.length ? 'rust' : undefined} />
        <Stat label="Paid this month" value={money(paidMonth.reduce((a, p) => a + (Number(p.cost) || 0), 0))} sub={`${paidMonth.length} payment(s)`} />
        <Stat label="Bought this month" value={`${boughtMonth.reduce((a, p) => a + (Number(p.head) || 0), 0)} hd`} sub={`${boughtMonth.length} group(s)`} />
      </section>

      <Card pad={false} title="Purchases from sellers" right={<span className="muted small">What Clay bought, and whether the seller is paid</span>}>
        <Table minWidth={860} rows={P} onRow={(p) => setPurchaseEdit(p)}
          empty={<Empty title={data.sellers.length ? 'No purchases recorded yet.' : 'No sellers yet.'} action={<Btn onClick={() => setPurchaseEdit({})}>+ Record a purchase</Btn>}>Record what Clay buys so it ties to the sale later.</Empty>}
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
        <Card pad={false} title="All sellers" right={<span className="muted small">Tap a seller to edit</span>}>
          <Table minWidth={620} rows={[...data.sellers].sort((a, b) => a.name.localeCompare(b.name))} onRow={(x) => setSellerEdit(x)}
            cols={[
              { key: 'name', label: 'Seller', w: '30%', render: (x) => { const n = P.filter((p) => p.seller_id === x.id).length; return <TwoLine main={x.name} sub={[x.town, n ? `bought from ${n}×` : ''].filter(Boolean).join(' · ')} />; } },
              { key: 'phone', label: 'Phone', w: '20%', render: (x) => (x.phone ? <a href={telHref(x.phone)} onClick={(e) => e.stopPropagation()}>{x.phone}</a> : '—') },
              { key: 'sell_months', label: 'Usually sells', w: '25%', render: (x) => x.sell_months || <span className="muted small">Not set</span> },
              { key: 'l', label: 'Their listings', w: '25%', render: (x) => { const ls = data.listings.filter((l) => l.seller_id === x.id); return ls.length ? <TwoLine main={`${ls.length} listing${ls.length > 1 ? 's' : ''}`} sub={ls.slice(0, 2).map((l) => l.name).join(', ')} /> : <span className="muted small">None yet</span>; } },
            ]} />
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
