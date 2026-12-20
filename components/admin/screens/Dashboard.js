'use client';
import { useState } from 'react';
import { useAdmin, monthStart, byId, listingOrder, leadMatches } from '../store';
import { needsHySold } from './Deals';
import ListingPanel, { listingSale } from '../listing-panel';
import AddBuyer from '../add-buyer';
import { PageHead, Stat, Card, Table, TwoLine, Badge, Btn, Empty, Modal, RecordForm, ago, telHref } from '../ui';
import { StatusPicker, copyListingLink, HY_MANAGE } from '../shared';
import { LEAD_FIELDS } from '../forms';

export default function Dashboard() {
  const { data, user, update, create, say, go, hy, syncHy } = useAdmin();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('For sale');
  const [logLead, setLogLead] = useState(false);
  const [open, setOpen] = useState(null);
  const [addBuyer, setAddBuyer] = useState(false);

  const L = [...data.listings].sort(listingOrder);
  const ms = monthStart();
  const sold = L.filter((l) => l.status === 'Sold' && !l.hy_history && l.sold_date && String(l.sold_date).slice(0, 10) >= ms);
  const stillPosted = L.filter((l) => l.status === 'Sold' && l.still_posted);
  const byListing = byId(L);
  const noSale = L.filter((l) => l.status === 'Sold' && !l.hy_history && !listingSale(l, data) && String(l.sold_date || '') >= monthStart());
  const hyUnsold = [...new Map(data.deals.map((d) => needsHySold(d, byListing)).filter(Boolean).map((l) => [l.id, l])).values()];
  const toCall = [
    ...data.tasks.filter((t) => !t.done).map((t) => ({ key: `t${t.id}`, name: t.person, phone: t.phone, href: '/admin/buyers', why: t.kind || 'Follow-up', note: t.reason, at: t.created_at })),
    ...data.leads.filter((l) => l.status === 'New').map((l) => { const m = leadMatches(l, L); return { key: `l${l.id}`, name: l.name, phone: l.phone || l.referrer_phone, href: l.kind === 'Seller' ? '/admin/pipeline' : '/admin/pipeline?tab=buyers', why: l.kind === 'Seller' ? 'Seller lead' : 'New lead', note: [l.wants, l.source].filter(Boolean).join(' · '), match: m.length ? m.map((x) => x.name).join(', ') : '', at: l.created_at }; }),
  ];
  const newLeads = data.leads.filter((l) => l.status === 'New').length;
  const waitingPrice = data.tasks.filter((t) => !t.done && t.kind === 'Wants a price').length;

  const shown = L.filter((l) => (filter === 'All' || (filter === 'For sale' ? l.status !== 'Sold' : l.status === filter)) && (!q || `${l.name} ${l.details || ''} ${l.category || ''}`.toLowerCase().includes(q.toLowerCase())));

  const bySource = {};
  for (const l of data.leads) bySource[l.source || 'Other'] = (bySource[l.source || 'Other'] || 0) + 1;
  const sources = Object.entries(bySource).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const maxS = Math.max(1, ...sources.map((s) => s[1]));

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
          <input type="search" className="search" placeholder="Search listings…" aria-label="Search listings" value={q} onChange={(e) => setQ(e.target.value)} />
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
          <span><strong>Still for sale on HerdYard:</strong> {hyUnsold.map((l) => l.name).join(', ')}. The deal has shipped or been paid. Mark {hyUnsold.length > 1 ? 'them' : 'it'} sold in HerdYard.</span>
          <a className="linkbtn" href={HY_MANAGE} target="_blank" rel="noopener noreferrer">Open HerdYard ↗</a>
        </div>
      )}
      {stillPosted.length > 0 && (
        <div className="alert" role="alert">
          <span><strong>{stillPosted.length} sold group{stillPosted.length > 1 ? 's' : ''} still posted</strong> on social: {stillPosted.slice(0, 2).map((l) => l.name).join(', ')}{stillPosted.length > 2 ? ` and ${stillPosted.length - 2} more` : ''}. Pull the posts, then mark them done.</span>
          <button type="button" className="linkbtn" onClick={markPulled}>Mark pulled</button>
        </div>
      )}

      <div className="row">
        <Card className="grow" pad={false} title="Listings" right={
          <div className="chips">
            {['For sale', 'Sold', 'All'].map((f) => (
              <button key={f} type="button" className={`chip${filter === f ? ' on' : ''}`} onClick={() => setFilter(f)}>{f === 'For sale' ? `For sale ${L.filter((l) => l.status !== 'Sold').length}` : f}</button>
            ))}
          </div>}>
          <Table minWidth={620} rows={shown.slice(0, 8)} onRow={(l) => setOpen(l)}
            empty={<Empty title={L.length ? (filter === 'For sale' ? 'Nothing for sale right now.' : 'Nothing matches.') : 'No listings yet.'} action={!L.length && <Btn onClick={() => syncHy(true)}>Sync HerdYard listings</Btn>}>{L.length ? (filter === 'For sale' ? 'List new cattle in HerdYard and they show up here.' : 'Try another filter or search.') : 'Listings come from Clay’s HerdYard store. Add a group there and it shows up here.'}</Empty>}
            cols={[
              { key: 'name', label: 'Group', w: '38%', render: (l) => (
                <span className="thumb-row">
                  {l.image ? <img src={l.image} alt="" className="thumb" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} /> : <span className="thumb" aria-hidden="true" />}
                  <TwoLine main={l.name} sub={[l.category, l.lot ? `Lot ${l.lot}` : '', l.breed].filter(Boolean).join(' · ')} />
                </span>
              ) },
              { key: 'head', label: 'Head', w: '9%' },
              { key: 'price', label: 'Price', w: '17%', render: (l) => (l.price ? `${l.price}${l.price_unit ? ` ${l.price_unit}` : ''}` : '—') },
              { key: 'status', label: 'Status', w: '20%', render: (l) => <StatusPicker listing={l} /> },
              { key: 'link', label: 'Link', w: '16%', render: (l) => <button type="button" className="linkbtn" onClick={() => copyListingLink(l, say)}>Copy</button> },
            ]} />
          {shown.length > 8 && <div className="card-foot"><button type="button" className="linkbtn" onClick={() => go('/admin/listings')}>See all {shown.length} listings →</button></div>}
        </Card>

        <Card className="narrow call-first" pad={false} title="To call today" right={<span className="head-links"><button type="button" className="linkbtn" onClick={() => go('/admin/pipeline?tab=buyers')}>New leads</button><button type="button" className="linkbtn" onClick={() => go('/admin/buyers?show=call')}>Buyers</button></span>}>
          {toCall.length ? (
            <ul className="list">
              {toCall.slice(0, 6).map((c) => (
                <li key={c.key} className="list-item">
                  <div className="li-top"><button type="button" className="lead-name" onClick={() => go(c.href)}>{c.name}</button><Badge kind={c.why === 'Match' ? 'rust' : c.why === 'Wants a price' ? 'amber' : c.why === 'New lead' ? 'blue' : c.why === 'Seller lead' ? 'purple' : 'gray'}>{c.why}</Badge></div>
                  <span className="muted small">{c.note || ago(c.at)}</span>
                  {c.match && <span className="match-hint">Matches: {c.match}</span>}
                  {c.phone && <a className="small call-link" href={telHref(c.phone)}>Call {c.phone}</a>}
                </li>
              ))}
            </ul>
          ) : <Empty title="Nobody to call right now.">New leads and buyer matches show up here.</Empty>}
          {toCall.length > 6 && <div className="card-foot muted small">+ {toCall.length - 6} more on the Pipeline and Buyers</div>}
        </Card>
      </div>

      <section className="two-col">
        <Card title="Leads by source">
          {sources.length ? (
            <div className="bars">
              {sources.map(([s, n]) => (
                <div className="bar" key={s}><span className="bar-l" title={s}>{s}</span><span className="bar-t"><span className="bar-f" style={{ width: `${(n / maxS) * 100}%` }} /></span><span className="bar-n">{n}</span></div>
              ))}
            </div>
          ) : <p className="muted">Once leads come in, you'll see which platforms bring buyers.</p>}
        </Card>
        <div className="card pad dark-card">
          <h2>New cattle in?</h2>
          <p>List the group in HerdYard. It shows up here on its own, and buyers whose wish lists match land on the Buyers page so Clay can call them first.</p>
          <div className="btn-row"><a className="btn btn-primary" href={HY_MANAGE} target="_blank" rel="noopener noreferrer">Open HerdYard ↗</a><Btn kind="ghost" onClick={() => syncHy(true)} disabled={hy.busy}>{hy.busy ? 'Syncing…' : 'Sync now'}</Btn></div>
        </div>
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
