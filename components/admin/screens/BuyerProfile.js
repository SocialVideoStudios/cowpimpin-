'use client';
import { useState } from 'react';
import { useAdmin, matchLevel, dealTotal } from '../store';
import { PageHead, Stat, Card, Table, Badge, Btn, Empty, Modal, RecordForm, money, shortDate, telHref, smsHref } from '../ui';
import { BUYER_FIELDS } from '../forms';

export default function BuyerProfile({ id }) {
  const { data, user, create, update, remove, say, go } = useAdmin();
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState('');
  const b = data.buyers.find((x) => x.id === id);
  if (!b) return <Card><Empty title="That buyer isn't here." action={<Btn onClick={() => go('/admin/buyers?tab=wish')}>Back to buyers</Btn>} /></Card>;

  const deals = data.deals.filter((d) => d.buyer_id === b.id);
  const closed = deals.filter((d) => d.stage === 'Paid' || d.closed_on);
  const head = closed.reduce((a, d) => a + (Number(d.head) || 0), 0);
  const notes = data.buyer_notes.filter((n) => n.buyer_id === b.id);
  const sent = data.buyers.filter((x) => x.id !== b.id && x.referrer && x.referrer.toLowerCase() === b.name.toLowerCase()).length;
  const matches = data.listings.filter((l) => l.status === 'Available' && matchLevel(l, b));
  const tags = [...String(b.categories || '').split(','), b.looking_for, b.head_min || b.head_max ? `${b.head_min ?? '?'}–${b.head_max ?? '?'} head` : '', b.weight_age, b.haul_limit ? `Hauls up to ${b.haul_limit} mi` : '']
    .map((s) => String(s || '').trim()).filter(Boolean);

  async function addNote(e) {
    e.preventDefault();
    if (!note.trim()) return;
    try { await create('buyer_notes', { buyer_id: b.id, author: user.name.split(' ')[0], body: note.trim() }); setNote(''); say('Note saved.'); } catch (x) { say(x.message, true); }
  }
  async function del() {
    if (!confirm(`Delete ${b.name}? Their notes go too. Deals stay.`)) return;
    await remove('buyers', b.id); say('Buyer deleted.'); go('/admin/buyers?tab=wish');
  }

  return (
    <>
      <PageHead crumb="← Buyers" onCrumb={() => go('/admin/buyers?tab=wish')} title={b.name}
        sub={[b.pays === 'On time' ? 'Repeat buyer' : null, b.town, b.phone, b.referrer && b.referrer !== 'None' ? `referred by ${b.referrer}` : b.source].filter(Boolean).join(' · ')}
        actions={<>
          <Btn kind="ghost" onClick={() => setEditing(true)}>Edit</Btn>
          {b.phone && <a className="btn btn-ghost" href={smsHref(b.phone)}>Text</a>}
          {b.phone && <a className="btn btn-primary" href={telHref(b.phone)}>Call</a>}
        </>} />

      <section className="stats4">
        <Stat label="Bought from Clay" value={`${closed.length} time${closed.length === 1 ? '' : 's'}`} sub={closed[0]?.closed_on ? `last ${shortDate(closed[0].closed_on)}` : 'no closed deals yet'} />
        <Stat label="Head bought" value={`${head} hd`} sub={`${deals.length} deal${deals.length === 1 ? '' : 's'} in all`} />
        <Stat label="Pays" value={b.pays || 'New'} sub="set by the team" tone={b.pays === 'On time' ? 'green' : b.pays === 'Slow' ? 'amber' : undefined} />
        <Stat label="Sent Clay" value={`${sent} buyer${sent === 1 ? '' : 's'}`} sub="as a referrer" />
      </section>

      <div className="row">
        <div className="col grow">
          <Card title="Looking for" right={<button type="button" className="linkbtn" onClick={() => setEditing(true)}>Edit wish list</button>}>
            {tags.length ? <div className="tagrow">{tags.map((t, i) => <span key={i} className="tag">{t}</span>)}</div> : <p className="muted">No wish list yet. Add what they want so new cattle get matched to them.</p>}
            {matches.length > 0 && (
              <div className="hl"><strong>Matches now:</strong> {matches.map((l) => `${l.name}${l.head ? ` · ${l.head} hd` : ''}`).join(', ')}<button type="button" className="linkbtn" onClick={() => go('/admin/listings')}>View</button></div>
            )}
          </Card>
          <Card pad={false} title="Purchase history">
            <Table minWidth={520} rows={deals} empty={<Empty title="No deals yet." />}
              cols={[
                { key: 'd', label: 'Date', w: '16%', render: (d) => shortDate(d.closed_on || String(d.created_at).slice(0, 10)) },
                { key: 'title', label: 'Cattle', w: '38%' },
                { key: 'head', label: 'Head', w: '12%' },
                { key: 't', label: 'Deal total', w: '16%', render: (d) => (d.price ? money(dealTotal(d)) : '—') },
                { key: 's', label: 'Stage', w: '18%', render: (d) => <Badge kind={d.stage === 'Paid' ? 'green' : 'amber'}>{d.stage}</Badge> },
              ]} />
          </Card>
        </div>
        <div className="col narrow">
          <Card title="Private notes" right={<span className="muted small">Only your team sees these</span>}>
            <ul className="notes">
              {notes.map((n) => (
                <li key={n.id}><span className="muted small"><strong>{n.author}</strong> {shortDate(String(n.created_at).slice(0, 10))}</span><p>{n.body}</p>
                  <button type="button" className="linkbtn muted-link small" onClick={async () => { await remove('buyer_notes', n.id); }}>Delete</button></li>
              ))}
            </ul>
            <form onSubmit={addNote} className="note-form" data-champion-form="off">
              <label className="field"><span className="field-l">Add a note</span><textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Pays on delivery, likes to see video first…" /></label>
              <div><button className="btn btn-primary btn-sm" type="submit">Save note</button></div>
            </form>
          </Card>
          <Card title="Haul & freight">
            <dl className="kv">
              <div><dt>From</dt><dd>Clay's pens</dd></div>
              <div><dt>To</dt><dd>{b.town || '—'}</dd></div>
              <div><dt>Distance</dt><dd>{b.miles ? `${b.miles} mi` : '—'}</dd></div>
              <div><dt>Freight per load</dt><dd>{b.freight || '—'}</dd></div>
              <div><dt>Will haul</dt><dd>{b.haul_limit ? `Up to ${b.haul_limit} mi` : '—'}</dd></div>
            </dl>
            <p className="muted small">Estimate only. Confirm the rate with the trucker.</p>
          </Card>
        </div>
      </div>

      {editing && (
        <Modal title={`Edit ${b.name}`} onClose={() => setEditing(false)} wide>
          <RecordForm fields={BUYER_FIELDS} initial={b} onCancel={() => setEditing(false)} submitLabel="Save buyer"
            danger={<Btn kind="danger" onClick={del}>Delete buyer</Btn>}
            onSubmit={async (v) => { await update('buyers', b.id, v); say('Buyer saved.'); setEditing(false); }} />
        </Modal>
      )}
    </>
  );
}
