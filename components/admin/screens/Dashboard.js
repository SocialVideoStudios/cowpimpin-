'use client';
import { useState } from 'react';
import { useAdmin, monthStart, byId, listingOrder, leadMatches, isSale, saleDate } from '../store';
import { needsHySold } from './Deals';
import ListingPanel, { listingSale } from '../listing-panel';
import AddBuyer from '../add-buyer';
import { PageHead, Stat, Card, Table, TwoLine, Badge, Btn, Empty, Modal, RecordForm, ago, telHref, shortDate } from '../ui';
import { StatusPicker, copyListingLink, HY_MANAGE } from '../shared';
import { LEAD_FIELDS } from '../forms';

export default function Dashboard() {
  const { data, user, update, create, say, go, hy, syncHy } = useAdmin();
  const [logLead, setLogLead] = useState(false);
  const [open, setOpen] = useState(null);
  const [addBuyer, setAddBuyer] = useState(false);

  const L = [...data.listings].sort(listingOrder);
  const ms = monthStart();
  // Sales this month: every recorded sale, plus listings marked sold with no sale recorded yet.
  const dealsMonth = data.deals.filter((d) => isSale(d) && saleDate(d) >= ms);
  const soldNoDeal = L.filter((l) => l.status === 'Sold' && !l.hy_history && !listingSale(l, data) && String(l.sold_date || '').slice(0, 10) >= ms);
  const sold = [...dealsMonth.map((d) => ({ head: d.head ?? data.listings.find((x) => x.id === d.listing_id)?.head })), ...soldNoDeal];
  const stillPosted = L.filter((l) => l.status === 'Sold' && l.still_posted);
  const byListing = byId(L);
  const noSale = L.filter((l) => l.status === 'Sold' && !l.hy_history && !listingSale(l, data) && String(l.sold_date || '') >= monthStart());
  const hyUnsold = [...new Map(data.deals.map((d) => needsHySold(d, byListing)).filter(Boolean).map((l) => [l.id, l])).values()];
  const toCall = [
    ...data.tasks.filter((t) => !t.done).map((t) => ({ table: 'tasks', id: t.id, key: `t${t.id}`, name: t.person, phone: t.phone, href: '/admin/buyers', why: t.kind || 'Follow-up', note: t.reason, at: t.created_at })),
    ...data.leads.filter((l) => l.status === 'New').map((l) => { const m = leadMatches(l, L); return { table: 'leads', id: l.id, key: `l${l.id}`, name: l.name, phone: l.phone || l.referrer_phone, href: l.kind === 'Seller' ? '/admin/pipeline' : '/admin/pipeline?tab=buyers', why: l.kind === 'Seller' ? 'Seller lead' : 'New lead', note: [l.wants, l.source].filter(Boolean).join(' · '), match: m.length ? m.map((x) => x.name).join(', ') : '', at: l.created_at }; }),
  ];
  const newLeads = data.leads.filter((l) => l.status === 'New').length;
  // "Called" right on the Dashboard: a call-list item is done, a new lead moves to Contacted.
  async function called(c) {
    try {
      await update(c.table, c.id, c.table === 'tasks' ? { done: true } : { status: 'Called' });
      say(`Marked ${c.name} as called.`);
    } catch (e) { say(e.message, true); }
  }
  const waitingPrice = data.tasks.filter((t) => !t.done && t.kind === 'Wants a price').length;


  const todayIso = new Date().toISOString().slice(0, 10);
  const weekOut = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
  const loadsSoon = data.loads.filter((x) => x.status !== 'Delivered' && (!x.pickup_date || String(x.pickup_date).slice(0, 10) <= weekOut))
    .sort((a, b) => String(a.pickup_date || '9999').localeCompare(String(b.pickup_date || '9999'))).slice(0, 6);

  async function markPulled() {
    try {
      await Promise.all(stillPosted.map((l) => update('listings', l.id, { still_posted: false })));
      say('Marked as pulled from social.');
    } catch (e) { say(e.message, true); }
  }

  const first = user.name.split(/\s+/)[0];
  return (
    <>
      <PageHead back={false} title={`Mornin', ${first}`} sub="Here's what's on the books today."
        actions={<>
          <Btn kind="ghost" onClick={() => setAddBuyer(true)}>+ Add a buyer</Btn><Btn onClick={() => setLogLead(true)}>+ Add a lead</Btn>
        </>} />

      <section className="stats4" aria-label="At a glance">
        <Stat label="Available" value={L.filter((l) => l.status === 'Available').length} sub="groups live" tone="green" />
        <Stat label="Pending" value={L.filter((l) => l.status === 'Pending').length} sub="awaiting delivery" tone="amber" />
        <Stat label="Sold this month" value={sold.length} sub={`${sold.reduce((a, l) => a + (Number(l.head) || 0), 0)} head`} />
        <Stat label="To call today" value={toCall.length} sub={[newLeads ? `${newLeads} new lead${newLeads === 1 ? '' : 's'}` : '', waitingPrice ? `${waitingPrice} want a price` : ''].filter(Boolean).join(' · ') || 'call list'} tone="rust" />
      </section>

      {noSale.length > 0 && (
        <div className="alert" role="alert">
          <span><strong>Who bought {noSale.length > 1 ? 'these' : 'it'}?</strong> {noSale.map((l) => l.name).join(', ')} {noSale.length > 1 ? 'are' : 'is'} sold, but the sale isn't recorded.</span>
          <button type="button" className="linkbtn" onClick={() => setOpen(noSale[0])}>Record the sale</button>
        </div>
      )}
      {hyUnsold.length > 0 && (
        <div className="alert" role="alert">
          <span><strong>Mark sold in HerdYard:</strong> {hyUnsold.map((l) => l.name).join(', ')}<span className="hide-sm">. The deal has shipped or been paid.</span></span>
          <a className="linkbtn" href={HY_MANAGE} target="_blank" rel="noopener noreferrer">Open HerdYard ↗</a>
        </div>
      )}
      {stillPosted.length > 0 && (
        <div className="alert" role="alert">
          <span><strong>{stillPosted.length} sold group{stillPosted.length > 1 ? 's' : ''} still posted on social.</strong><span className="hide-sm"> {stillPosted.slice(0, 2).map((l) => l.name).join(', ')}{stillPosted.length > 2 ? ` and ${stillPosted.length - 2} more` : ''}. Pull the posts, then mark them done.</span></span>
          <button type="button" className="linkbtn" onClick={markPulled}>Mark pulled</button>
        </div>
      )}

      <div className="row">
        <Card className="grow call-first" pad={false} title="To call today" right={<span className="head-links"><button type="button" className="linkbtn" onClick={() => go('/admin/pipeline?tab=buyers')}>New leads</button><button type="button" className="linkbtn" onClick={() => go('/admin/buyers?show=call')}>Buyers</button></span>}>
          {toCall.length ? (
            <ul className="list">
              {toCall.slice(0, 6).map((c) => (
                <li key={c.key} className="list-item">
                  <div className="li-top"><button type="button" className="lead-name" onClick={() => go(c.href)}>{c.name}</button><Badge kind={c.why === 'Match' ? 'rust' : c.why === 'Wants a price' ? 'amber' : c.why === 'New lead' ? 'blue' : c.why === 'Seller lead' ? 'purple' : 'gray'}>{c.why}</Badge></div>
                  <span className="muted small">{c.note || ago(c.at)}</span>
                  {c.match && <span className="match-hint">Matches: {c.match}</span>}
                  <span className="dash-acts">
                    {c.phone && <a className="small call-link" href={telHref(c.phone)}>Call {c.phone}</a>}
                    <button type="button" className="done-btn" onClick={() => called(c)} aria-label={`Mark ${c.name} as called`}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>Called</button>
                  </span>
                </li>
              ))}
            </ul>
          ) : <Empty title="Nobody to call right now.">New leads and buyer matches show up here.</Empty>}
          {toCall.length > 6 && <div className="card-foot muted small">+ {toCall.length - 6} more on the Pipeline and Buyers</div>}
        </Card>
      </div>

      <section className={L.some((l) => l.status === 'Available') ? '' : 'two-col'}>
        <Card pad={false} title="Trucking this week" right={<button type="button" className="linkbtn" onClick={() => go('/admin/pipeline?tab=trucking')}>All loads</button>}>
          {loadsSoon.length ? (
            <ul className="list">
              {loadsSoon.map((x) => {
                const d = data.deals.find((y) => y.id === x.deal_id);
                const late = x.pickup_date && String(x.pickup_date).slice(0, 10) < todayIso;
                return (
                  <li key={x.id} className="list-item">
                    <div className="li-top"><strong>{d?.title || 'Load'}</strong><Badge kind={late ? 'rust' : 'blue'}>{x.pickup_date ? `${late ? 'Was ' : ''}${shortDate(x.pickup_date)}${x.pickup_time ? ` · ${x.pickup_time}` : ''}` : 'No date'}</Badge></div>
                    <span className="muted small">{[x.trucker || 'Trucker not set', [x.route_from, x.route_to].filter(Boolean).join(' → ')].filter(Boolean).join(' · ')}</span>
                  </li>
                );
              })}
            </ul>
          ) : <Empty title="No loads this week.">Schedule one from a sale, or on the Pipeline's Trucking tab.</Empty>}
        </Card>
        {!L.some((l) => l.status === 'Available') && <div className="card pad dark-card">
          <h2>Nothing for sale right now</h2>
          <p>List the group in HerdYard. It shows up here on its own, and buyers whose wish lists match land on the Buyers page so Clay can call them first.</p>
          <div className="btn-row"><a className="btn btn-primary" href={HY_MANAGE} target="_blank" rel="noopener noreferrer">Open HerdYard ↗</a><Btn kind="ghost" onClick={() => syncHy(true)} disabled={hy.busy}>{hy.busy ? 'Syncing…' : 'Sync now'}</Btn></div>
        </div>}
      </section>

      {logLead && (
        <Modal title="Add a lead" onClose={() => setLogLead(false)}>
          <RecordForm fields={LEAD_FIELDS} initial={{ kind: 'Buyer', referrer: 'None', status: 'New' }} onCancel={() => setLogLead(false)} submitLabel="Save lead"
            onSubmit={async (v) => { await create('leads', v); say('Lead saved.'); setLogLead(false); }} />
        </Modal>
      )}
      {open && <ListingPanel listing={open} onClose={() => setOpen(null)} />}
      {addBuyer && <AddBuyer onClose={() => setAddBuyer(false)} />}
    </>
  );
}
