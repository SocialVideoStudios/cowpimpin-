'use client';
import { useState } from 'react';
import { useAdmin, matchLevel, dealTotal, lastTalk, byId } from '../store';
import ListingPanel from '../listing-panel';
import { PageHead, Stat, Card, Table, Badge, Btn, Empty, Modal, RecordForm, money, shortDate, telHref, smsHref, ago, listOf } from '../ui';
import { BUYER_FIELDS } from '../forms';

export default function BuyerProfile({ id }) {
  const { data, user, create, update, remove, say, go } = useAdmin();
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState('');
  const [panel, setPanel] = useState(null);
  const b = data.buyers.find((x) => x.id === id);
  if (!b) return <Card><Empty title="That buyer isn't here." action={<Btn onClick={() => go('/admin/buyers?tab=wish')}>Back to buyers</Btn>} /></Card>;

  const deals = data.deals.filter((d) => d.buyer_id === b.id);
  const closed = deals.filter((d) => d.stage === 'Paid' || d.closed_on);
  const head = closed.reduce((a, d) => a + (Number(d.head) || 0), 0);
  const notes = data.buyer_notes.filter((n) => n.buyer_id === b.id);
  const sent = data.buyers.filter((x) => x.id !== b.id && x.referrer && x.referrer.toLowerCase() === b.name.toLowerCase()).length;
  const matches = data.listings.filter((l) => l.status === 'Available' && matchLevel(l, b));
  const tags = [
    ...listOf(b.categories),
    b.head_min || b.head_max ? `${b.head_min ?? '?'}–${b.head_max ?? '?'} head` : '',
    b.max_price ? `Pays up to ${money(b.max_price)}/hd` : '',
    b.weight_age,
    ...listOf(b.breeds_ok).map((x) => `Likes ${x}`),
    ...listOf(b.breeds_no).map((x) => `No ${x}`),
    b.haul_limit ? `Hauls up to ${b.haul_limit} mi` : '',
  ].map((x) => String(x || '').trim()).filter(Boolean);
  const when = b.buyer_type === 'Seasonal' && b.months ? `Buys in ${b.months}` : b.need_by === 'By a date' && b.need_date ? `Needs cattle by ${shortDate(b.need_date)}` : b.need_by && b.need_by !== 'Just looking' ? `Needs cattle ${b.need_by.toLowerCase()}` : b.need_by === 'Just looking' ? 'Just looking' : '';
  const timeline = buildTimeline(b, data);

  async function addNote(e) {
    e.preventDefault();
    if (!note.trim()) return;
    try { await create('buyer_notes', { buyer_id: b.id, author: user.name.split(' ')[0], body: note.trim() }); setNote(''); say('Note saved.'); } catch (x) { say(x.message, true); }
  }
  async function del() {
    if (!confirm(`Remove ${b.name} as a buyer? Their notes go too. Past sales stay on record without a buyer name. This can't be undone.`)) return;
    await remove('buyers', b.id); say(`${b.name} removed.`); go('/admin/buyers?tab=wish');
  }

  return (
    <>
      <PageHead title={b.name}
        sub={<>{[b.buyer_type ? `${b.buyer_type} buyer` : null, b.operation, b.town, b.phone, b.contact_pref ? `prefers ${b.contact_pref.toLowerCase()}${b.best_time ? `, ${b.best_time.toLowerCase()}` : ''}` : null].filter(Boolean).join(' · ')}{Number(b.rating) ? <span className="stars"> {'★'.repeat(Number(b.rating))}</span> : null}{b.status !== 'Active' && b.status ? <> <Badge kind={b.status === 'Paused' ? 'amber' : 'gray'}>{b.status}{b.status === 'Paused' && b.paused_until ? ` until ${shortDate(b.paused_until)}` : ''}</Badge></> : null}{b.no_texts ? <> <Badge kind="rust">No texts</Badge></> : null}</>}
        actions={<>
          <Btn kind="ghost" onClick={() => setEditing(true)}>Edit</Btn>
          {b.phone && <a className="btn btn-ghost" href={smsHref(b.phone)}>Text</a>}
          {b.phone && <a className="btn btn-primary" href={telHref(b.phone)}>Call</a>}
        </>} />

      <section className="stats4">
        <Stat label="Bought from Clay" value={`${closed.length} time${closed.length === 1 ? '' : 's'}`} sub={closed[0]?.closed_on ? `last ${shortDate(closed[0].closed_on)}` : 'no closed deals yet'} />
        <Stat label="Head bought" value={`${head} hd`} sub={`${deals.length} deal${deals.length === 1 ? '' : 's'} in all`} />
        <Stat label="Last talked" value={lastTalk(b)} sub={b.last_contact ? shortDate(String(b.last_contact).slice(0, 10)) : 'calls, notes and sends count'} tone={/months|Not yet/.test(lastTalk(b)) ? 'rust' : undefined} />
        <Stat label="Pays" value={b.pays || 'New'} sub={sent ? `sent Clay ${sent} buyer${sent === 1 ? '' : 's'}` : 'set by the team'} tone={b.pays === 'On time' ? 'green' : b.pays === 'Slow' ? 'amber' : undefined} />
      </section>

      <div className="row">
        <div className="col grow">
          <Card title="Looking for" right={<button type="button" className="linkbtn" onClick={() => setEditing(true)}>Edit wish list</button>}>
            {when && <p className="when-line">{when}</p>}
            {tags.length ? <div className="tagrow">{tags.map((t, i) => <span key={i} className={`tag${t.startsWith('No ') ? ' tag-no' : ''}`}>{t}</span>)}</div> : <p className="muted">No wish list yet. Add what they want so new cattle get matched to them.</p>}
            {b.looking_for && <p className="small">{b.looking_for}</p>}
            {matches.length > 0 && (
              <div className="hl"><strong>Matches now:</strong>{' '}
                <span>{matches.map((l, i) => <span key={l.id}>{i ? ', ' : ''}<button type="button" className="linkbtn" onClick={() => setPanel(l)}>{l.name}{l.head ? ` · ${l.head} hd` : ''}</button></span>)}</span>
              </div>
            )}
          </Card>
          <Card pad={false} title="Purchase history">
            <Table minWidth={520} rows={deals} empty={<Empty title="No deals yet." />}
              cols={[
                { key: 'd', label: 'Date', w: '16%', render: (d) => shortDate(d.closed_on || String(d.created_at).slice(0, 10)) },
                { key: 'title', label: 'Cattle', w: '38%', render: (d) => data.listings.find((l) => l.id === d.listing_id)?.name || d.title },
                { key: 'head', label: 'Head', w: '12%' },
                { key: 't', label: 'Deal total', w: '16%', render: (d) => (d.price ? money(dealTotal(d)) : '—') },
                { key: 's', label: 'Stage', w: '18%', render: (d) => <Badge kind={d.stage === 'Paid' ? 'green' : 'amber'}>{d.stage}</Badge> },
              ]} />
          </Card>
        </div>
        <div className="col narrow">
          <Card title="History" right={<span className="muted small">Only your team sees this</span>}>
            <form onSubmit={addNote} className="note-form" data-champion-form="off">
              <label className="field"><span className="field-l">Add a note</span><textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Pays on delivery, likes to see video first…" /></label>
              <div><button className="btn btn-primary btn-sm" type="submit" disabled={!note.trim()}>Save note</button></div>
            </form>
            {timeline.length ? (
              <ul className="timeline">
                {timeline.map((t) => (
                  <li key={t.key} className={`tl-${t.kind}`}>
                    <span className="tl-dot" aria-hidden="true" />
                    <div><span className="tl-what">{t.what}</span><span className="muted small block">{t.who ? `${t.who} · ` : ''}{ago(t.at)}</span>
                      {t.noteId && <button type="button" className="linkbtn muted-link small" onClick={async () => { if (confirm('Delete this note?')) await remove('buyer_notes', t.noteId); }}>Delete</button>}</div>
                  </li>
                ))}
              </ul>
            ) : <p className="muted small">Calls, listings sent, notes, deals and deliveries show up here.</p>}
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

      {panel && <ListingPanel listing={panel} onClose={() => setPanel(null)} />}
      {editing && (
        <Modal title={`Edit ${b.name}`} onClose={() => setEditing(false)} wide>
          <RecordForm fields={BUYER_FIELDS} initial={{ status: 'Active', ...b, rating: b.rating ? String(b.rating) : '' }} onCancel={() => setEditing(false)} submitLabel="Save buyer"
            danger={<Btn kind="danger" onClick={del}>Remove buyer</Btn>}
            onSubmit={async (v) => { await update('buyers', b.id, v); say('Buyer saved.'); setEditing(false); }} />
        </Modal>
      )}
    </>
  );
}

// Everything that happened with this buyer, newest first.
function buildTimeline(b, data) {
  const listings = byId(data.listings);
  const deals = data.deals.filter((d) => d.buyer_id === b.id);
  const dealIds = new Set(deals.map((d) => d.id));
  const items = [
    ...data.buyer_notes.filter((n) => n.buyer_id === b.id).map((n) => ({ key: `n${n.id}`, kind: 'note', at: n.created_at, what: n.body, who: n.author, noteId: n.id })),
    ...data.tasks.filter((t) => t.buyer_id === b.id && t.done).map((t) => ({ key: `t${t.id}`, kind: 'call', at: t.updated_at || t.created_at, what: `Called${t.reason ? `: ${t.reason}` : ''}` })),
    ...data.sends.filter((x) => x.buyer_id === b.id).map((x) => ({ key: `s${x.id}`, kind: 'send', at: x.sent_at, who: x.by_name, what: `Sent ${listings.get(x.listing_id)?.name || 'a listing'}${x.channel ? ` by ${x.channel.toLowerCase()}` : ''}${x.interest && x.interest !== 'No answer' ? ` · ${x.interest.toLowerCase()}` : ''}` })),
    ...deals.map((d) => ({ key: `d${d.id}`, kind: 'deal', at: d.created_at, what: `Deal: ${d.title}${d.price ? ` · ${money(dealTotal(d))}` : ''} (${d.stage})` })),
    ...data.loads.filter((l) => dealIds.has(l.deal_id) && l.status === 'Delivered').map((l) => ({ key: `l${l.id}`, kind: 'load', at: `${String(l.pickup_date || l.created_at).slice(0, 10)}T12:00:00`, what: `Delivered${l.head_loaded ? ` ${l.head_loaded} hd` : ''}${l.route_to ? ` to ${l.route_to}` : ''}` })),
    ...data.leads.filter((l) => l.buyer_id === b.id).map((l) => ({ key: `q${l.id}`, kind: 'lead', at: l.created_at, what: `Inquiry from ${l.source || 'the website'}${l.wants ? `: ${l.wants}` : ''}` })),
  ];
  return items.filter((x) => x.at).sort((a, c) => String(c.at).localeCompare(String(a.at)));
}
