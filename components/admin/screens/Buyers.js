'use client';
import { useState } from 'react';
import { useAdmin, matchLevel } from '../store';
import { PageHead, Tabs, Card, Table, TwoLine, Badge, Btn, Empty, Modal, RecordForm, ago, shortDate, telHref, smsHref, downloadCsv, today } from '../ui';
import { LEAD_FIELDS, BUYER_FIELDS, TASK_FIELDS } from '../forms';
import { HY_MANAGE } from '../shared';

const KIND_BADGE = { Match: 'rust', 'Wants a price': 'amber', 'New lead': 'blue', 'Follow-up': 'gray', Seller: 'purple' };

export default function Buyers() {
  const { data } = useAdmin();
  const initial = typeof window !== 'undefined' ? new URLSearchParams(location.search).get('tab') : null;
  const [tab, setTab] = useState(initial || 'call');
  const openTasks = data.tasks.filter((t) => !t.done).length + data.leads.filter((l) => l.status === 'New').length;
  const newLeads = data.leads.filter((l) => l.status === 'New').length;
  return (
    <>
      <PageHead title="Buyers" sub="Everyone Clay needs to talk to, and what they are after." />
      <Tabs value={tab} onChange={setTab} tabs={[
        { id: 'call', label: 'To call', count: openTasks || '' },
        { id: 'leads', label: 'Leads', count: newLeads ? `${newLeads} new` : '' },
        { id: 'wish', label: 'Wish lists & matches' },
      ]} />
      {tab === 'call' && <ToCall />}
      {tab === 'leads' && <Leads />}
      {tab === 'wish' && <WishLists />}
    </>
  );
}

function ToCall() {
  const { data, update, create, say } = useAdmin();
  const [adding, setAdding] = useState(false);
  const items = [
    ...data.tasks.filter((t) => !t.done).map((t) => ({ key: `t${t.id}`, type: 'task', id: t.id, name: t.person, phone: t.phone, kind: t.kind || 'Follow-up', note: t.reason, due: t.due, at: t.created_at })),
    ...data.leads.filter((l) => l.status === 'New').map((l) => ({ key: `l${l.id}`, type: 'lead', id: l.id, name: l.name, phone: l.phone, kind: 'New lead', note: [l.wants, l.source, l.referrer && l.referrer !== 'None' ? `referred by ${l.referrer}` : ''].filter(Boolean).join(' · '), at: l.created_at })),
  ];
  async function done(it) {
    try {
      if (it.type === 'task') await update('tasks', it.id, { done: true });
      else await update('leads', it.id, { status: 'Called' });
      say(`Marked ${it.name} as called.`);
    } catch (e) { say(e.message, true); }
  }
  return (
    <>
      <div className="bar-row"><p className="muted">This is the same list Clay gets in his morning text.</p><Btn kind="ghost" onClick={() => setAdding(true)}>+ Add someone to call</Btn></div>
      {items.length ? (
        <div className="call-grid">
          {items.map((it) => (
            <article key={it.key} className="call-card">
              <div className="li-top"><strong>{it.name}</strong><Badge kind={KIND_BADGE[it.kind] || 'gray'}>{it.kind}</Badge></div>
              <p className="muted small">{it.note || 'No note'}{it.due ? ` · by ${shortDate(it.due)}` : ''} · {ago(it.at)}</p>
              <div className="call-acts">
                {it.phone ? <a className="btn btn-primary" href={telHref(it.phone)}>Call</a> : <span className="btn btn-ghost disabled" aria-disabled="true">No phone</span>}
                {it.phone && <a className="btn btn-ghost" href={smsHref(it.phone)}>Text</a>}
                <button type="button" className="btn btn-ghost icon-btn" aria-label={`Mark ${it.name} as called`} onClick={() => done(it)}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2F6B3A" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : <Card><Empty title="Nobody to call right now.">New website leads, logged leads and buyer matches land here.</Empty></Card>}
      {adding && (
        <Modal title="Add someone to call" onClose={() => setAdding(false)}>
          <RecordForm fields={TASK_FIELDS} onCancel={() => setAdding(false)} submitLabel="Add to list"
            onSubmit={async (v) => { await create('tasks', v); say('Added to the call list.'); setAdding(false); }} />
        </Modal>
      )}
    </>
  );
}

function Leads() {
  const { data, create, update, say, go } = useAdmin();
  const [edit, setEdit] = useState(null);
  async function toBuyer(l) {
    try {
      const wish = { looking_for: l.wants, categories: l.categories || null, town: l.town || null };
      if (l.head) { wish.head_min = Math.max(1, Math.round(l.head * 0.75)); wish.head_max = Math.round(l.head * 1.25); }
      const b = await create('buyers', { name: l.name, phone: l.phone, email: l.email, source: l.source, referrer: l.referrer, ...wish });
      await update('leads', l.id, { buyer_id: b.id, status: l.status === 'New' ? 'Called' : l.status });
      say(l.categories ? 'Buyer added with their wish list from the website. They will show up in matches.' : 'Buyer added. Fill in their wish list so they show up in matches.');
      go(`/admin/buyers/${b.id}`);
    } catch (e) { say(e.message, true); }
  }
  return (
    <>
      <div className="bar-row"><p className="muted">Every inquiry: from the website, Messenger, calls and texts. Source and referrer are required.</p><span className="btn-row"><Btn kind="ghost" disabled={!data.leads.length} onClick={() => downloadCsv(`cowpimpin-leads-${today()}.csv`, ['Name', 'Phone', 'Email', 'Wants', 'Kind', 'Head', 'Where', 'Source', 'Referred by', 'Referrer phone', 'Status', 'Date'], data.leads.map((l) => [l.name, l.phone, l.email, l.wants, l.categories, l.head, l.town, l.source, l.referrer, l.referrer_phone, l.status, String(l.created_at).slice(0, 10)]))}>Export</Btn><Btn onClick={() => setEdit({})}>+ Log a lead</Btn></span></div>
      <p className="note">Questions buyers send from a HerdYard listing (its cart or contact button) go to HerdYard, not here. Check them in <a href={HY_MANAGE} target="_blank" rel="noopener noreferrer">HerdYard ↗</a> and log the good ones with "+ Log a lead" so they get called.</p>
      <Card pad={false}>
        <Table minWidth={860} rows={data.leads} onRow={(l) => setEdit(l)}
          empty={<Empty title="No leads yet.">Website inquiries arrive here automatically. Log Messenger, call and text leads with the button above.</Empty>}
          cols={[
            { key: 'name', label: 'Buyer', w: '20%', render: (l) => <TwoLine main={l.name} sub={l.phone || l.email} /> },
            { key: 'wants', label: 'Wants', w: '26%', render: (l) => l.wants || '—' },
            { key: 'source', label: 'Source', w: '13%', render: (l) => <Badge kind="blue">{l.source}</Badge> },
            { key: 'referrer', label: 'Referred by', w: '13%' },
            { key: 'status', label: 'Status', w: '11%', render: (l) => <Badge kind={l.status === 'New' ? 'rust' : l.status === 'Won' ? 'green' : 'gray'}>{l.status}</Badge> },
            { key: 'when', label: 'When', w: '9%', render: (l) => ago(l.created_at) },
            { key: 'b', label: '', w: '8%', render: (l) => (l.buyer_id ? <button type="button" className="linkbtn" onClick={() => go(`/admin/buyers/${l.buyer_id}`)}>Buyer</button> : <button type="button" className="linkbtn" onClick={() => toBuyer(l)}>Make buyer</button>) },
          ]} />
      </Card>
      {edit && (
        <Modal title={edit.id ? 'Edit lead' : 'Log a lead'} onClose={() => setEdit(null)}>
          <RecordForm fields={[...LEAD_FIELDS, ...(edit.id ? [{ k: 'status', label: 'Status', type: 'select', options: ['New', 'Called', 'Won', 'Lost'], blank: false }] : [])]}
            initial={edit.id ? edit : { referrer: 'None' }} onCancel={() => setEdit(null)} submitLabel="Save lead"
            onSubmit={async (v) => { if (edit.id) await update('leads', edit.id, v); else await create('leads', v); say('Lead saved.'); setEdit(null); }} />
        </Modal>
      )}
    </>
  );
}

function WishLists() {
  const { data, create, say, go } = useAdmin();
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState('');
  const fresh = data.listings.filter((l) => l.status === 'Available').sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
  const matches = fresh ? data.buyers.map((b) => ({ b, level: matchLevel(fresh, b) })).filter((m) => m.level).sort((a, b) => (a.level === 'Strong' ? -1 : 1)) : [];
  const onList = new Set(data.tasks.filter((t) => !t.done && t.listing_id === fresh?.id).map((t) => t.buyer_id));
  const countMatches = (b) => data.listings.filter((l) => l.status === 'Available' && matchLevel(l, b)).length;
  const buyers = data.buyers.filter((b) => !q || `${b.name} ${b.looking_for || ''} ${b.categories || ''} ${b.town || ''}`.toLowerCase().includes(q.toLowerCase()));

  async function addToCalls(b) {
    try {
      await create('tasks', { person: b.name, phone: b.phone, kind: 'Match', reason: `Matches ${fresh.name}${fresh.head ? ` · ${fresh.head} hd` : ''}`, buyer_id: b.id, listing_id: fresh.id });
      say(`${b.name} added to Clay's call list.`);
    } catch (e) { say(e.message, true); }
  }
  return (
    <>
      {fresh && (
        <section className="match-band">
          <div className="mb-head">
            <span className="eyebrow">Just listed</span>
            <h2>{fresh.name}{fresh.head ? ` · ${fresh.head} hd` : ''}</h2>
            <span className="mb-sub">{[fresh.bred_to && `Bred to ${fresh.bred_to}`, fresh.calving, fresh.location].filter(Boolean).join(' · ')}</span>
            <span className="mb-count">{matches.length ? `${matches.length} buyer${matches.length > 1 ? 's' : ''} match` : 'No matches yet'}</span>
          </div>
          {matches.length ? (
            <div className="mb-grid">
              {matches.slice(0, 3).map(({ b, level }) => (
                <div key={b.id} className="mb-card">
                  <div className="li-top"><button type="button" className="mb-name" onClick={() => go(`/admin/buyers/${b.id}`)}>{b.name}</button><span className={`mb-fit ${level === 'Strong' ? 'strong' : ''}`}>{level}</span></div>
                  <p>{[b.looking_for || b.categories, b.head_min || b.head_max ? `${b.head_min ?? '?'}–${b.head_max ?? '?'} hd` : ''].filter(Boolean).join(' · ')}</p>
                  <div className="mb-acts">
                    {b.phone ? <a className="btn btn-primary btn-sm" href={telHref(b.phone)}>Call</a> : null}
                    {onList.has(b.id) ? <span className="mb-on">On call list</span> : <button type="button" className="btn btn-sm btn-onDark" onClick={() => addToCalls(b)}>Add to call list</button>}
                  </div>
                </div>
              ))}
            </div>
          ) : <p className="mb-empty">Add buyers' wish lists below and matching buyers will show up here.</p>}
          {matches.length > 3 && <p className="mb-more">+ {matches.length - 3} more: {matches.slice(3).map((m) => m.b.name).join(', ')}</p>}
        </section>
      )}
      <Card pad={false} title="Buyer wish lists" right={<>
        <input type="search" className="search sm" placeholder="Search buyers…" aria-label="Search buyers" value={q} onChange={(e) => setQ(e.target.value)} />
        <Btn small kind="ghost" disabled={!data.buyers.length} onClick={() => downloadCsv(`cowpimpin-buyers-${today()}.csv`, ['Name', 'Phone', 'Email', 'Town', 'Looking for', 'Categories', 'Head min', 'Head max', 'Haul limit (mi)', 'Freight', 'Pays', 'Source', 'Referred by', 'Notes'], data.buyers.map((b) => [b.name, b.phone, b.email, b.town, b.looking_for, b.categories, b.head_min, b.head_max, b.haul_limit, b.freight, b.pays, b.source, b.referrer, b.notes]))}>Export buyers</Btn>
        <Btn small onClick={() => setAdding(true)}>+ Add a buyer</Btn>
      </>}>
        <Table minWidth={860} rows={buyers} onRow={(b) => go(`/admin/buyers/${b.id}`)}
          empty={<Empty title="No buyers yet.">Add the buyers Clay knows, with what they're looking for, so new cattle can be matched to them.</Empty>}
          cols={[
            { key: 'name', label: 'Buyer', w: '18%', render: (b) => <TwoLine main={<a href={`/admin/buyers/${b.id}`} onClick={(e) => { e.preventDefault(); go(`/admin/buyers/${b.id}`); }}>{b.name}</a>} sub={b.referrer && b.referrer !== 'None' ? `Referred by ${b.referrer}` : b.source} /> },
            { key: 'looking_for', label: 'Looking for', w: '24%', render: (b) => b.looking_for || b.categories || '—' },
            { key: 'head', label: 'Head', w: '9%', render: (b) => (b.head_min || b.head_max ? `${b.head_min ?? ''}–${b.head_max ?? ''}` : '—') },
            { key: 'weight_age', label: 'Weight / age', w: '13%' },
            { key: 'haul', label: 'Haul limit', w: '10%', render: (b) => (b.haul_limit ? `${b.haul_limit} mi` : '—') },
            { key: 'pays', label: 'Pays', w: '11%', render: (b) => <Badge kind={b.pays === 'On time' ? 'green' : b.pays === 'Slow' ? 'amber' : 'gray'}>{b.pays || 'New'}</Badge> },
            { key: 'm', label: 'Matches', w: '15%', render: (b) => { const n = countMatches(b); return <Badge kind={n ? 'green' : 'gray'}>{n ? `${n} listing${n > 1 ? 's' : ''}` : 'None yet'}</Badge>; } },
          ]} />
      </Card>
      {adding && (
        <Modal title="Add a buyer" onClose={() => setAdding(false)} wide>
          <RecordForm fields={BUYER_FIELDS} initial={{ referrer: 'None', pays: 'New' }} onCancel={() => setAdding(false)} submitLabel="Add buyer"
            onSubmit={async (v) => { const b = await create('buyers', v); say('Buyer added.'); setAdding(false); go(`/admin/buyers/${b.id}`); }} />
        </Modal>
      )}
    </>
  );
}
