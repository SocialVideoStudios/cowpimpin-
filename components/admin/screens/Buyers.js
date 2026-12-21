'use client';
import { useState } from 'react';
import { useAdmin, matchLevel, findDuplicate, lastTalk, buyerRank } from '../store';
import { PageHead, Card, Table, TwoLine, Badge, Btn, Empty, Modal, RecordForm, shortDate, telHref, smsHref, downloadCsv, today, money, RemoveLink } from '../ui';
import { TASK_FIELDS } from '../forms';
import ListingPanel from '../listing-panel';
import AddBuyer from '../add-buyer';
import BuyerPicker from '../buyer-picker';

const KIND_BADGE = { Match: 'rust', 'Wants a price': 'amber', 'New lead': 'blue', 'Follow-up': 'gray', Seller: 'purple' };

// One page for every buyer: what they want, who needs a call, and every action, as a list or as cards.
export default function Buyers() {
  const { data, create, update, remove, say, go } = useAdmin();
  const params = typeof window !== 'undefined' ? new URLSearchParams(location.search) : null;
  const [show, setShow] = useState(params?.get('show') === 'call' ? 'call' : 'all');
  const [view, setView] = useState(() => {
    try { return localStorage.getItem('cp-buyers-view') || (window.innerWidth < 760 ? 'cards' : 'list'); } catch { return 'list'; }
  });
  const [q, setQ] = useState('');
  const [addingBuyer, setAddingBuyer] = useState(false);
  const [addingCall, setAddingCall] = useState(false);
  const [panel, setPanel] = useState(null);
  const pickView = (v) => { setView(v); try { localStorage.setItem('cp-buyers-view', v); } catch {} };

  const open = data.tasks.filter((t) => !t.done);
  const ids = new Set(data.buyers.map((b) => b.id));
  const countMatches = (b) => data.listings.filter((l) => l.status === 'Available' && matchLevel(l, b)).length;
  // Buyers, plus anyone on the call list who isn't a buyer yet.
  const rows = [
    ...data.buyers.map((b) => ({ key: `b${b.id}`, b, name: b.name, phone: b.phone, calls: open.filter((t) => t.buyer_id === b.id) })),
    ...open.filter((t) => !t.buyer_id || !ids.has(t.buyer_id)).map((t) => ({ key: `t${t.id}`, b: null, name: t.person, phone: t.phone, calls: [t] })),
  ];
  const toCall = rows.filter((r) => r.calls.length).length;
  const shown = rows
    .filter((r) => show === 'all' || (show === 'call' ? r.calls.length : (r.b?.status || 'Active') === show))
    .filter((r) => !q || `${r.name} ${r.b?.looking_for || ''} ${r.b?.categories || ''} ${r.b?.town || ''} ${r.phone || ''}`.toLowerCase().includes(q.toLowerCase()))
    .sort((x, y) => (y.calls.length > 0) - (x.calls.length > 0)
      || String(x.calls[0]?.due || '9999').localeCompare(String(y.calls[0]?.due || '9999'))
      || ((x.b?.status === 'Done') - (y.b?.status === 'Done'))
      || x.name.localeCompare(y.name));

  async function called(t, name) {
    try { await update('tasks', t.id, { done: true }); say(`Marked ${name} as called.`); } catch (e) { say(e.message, true); }
  }
  async function makeBuyer(r) {
    const t = r.calls[0];
    const dup = findDuplicate(data.buyers, { name: r.name, phone: r.phone });
    const b = dup || await create('buyers', { name: r.name, phone: r.phone || null, status: 'Active', source: 'Phone call', referrer: 'None' });
    for (const x of r.calls) await update('tasks', x.id, { buyer_id: b.id });
    say(dup ? `Linked to ${b.name}.` : `${b.name} is a buyer now.`);
    if (!dup && t) go(`/admin/buyers/${b.id}`);
  }
  const removeText = (b) => `Remove ${b.name} as a buyer? Their notes go too. Past sales stay on record without a buyer name. This can't be undone.`;
  const wants = (b) => [b.categories || b.looking_for, b.head_min || b.head_max ? `${b.head_min ?? '?'}–${b.head_max ?? '?'} hd` : '', b.max_price ? `up to ${money(b.max_price)}/hd` : '', b.need_by && b.need_by !== 'Just looking' ? (b.need_by === 'By a date' && b.need_date ? `by ${shortDate(b.need_date)}` : b.need_by.toLowerCase()) : ''].filter(Boolean);
  const statusBadge = (b) => <Badge kind={b.status === 'Paused' ? 'amber' : b.status === 'Done' ? 'gray' : 'green'}>{b.status || 'Active'}</Badge>;
  const openBuyer = (r) => (r.b ? go(`/admin/buyers/${r.b.id}`) : null);

  const isFiller = (txt) => !txt || /^give them a call\.?$/i.test(txt.trim());
  const NextStep = ({ t }) => {
    const late = t.due && String(t.due).slice(0, 10) < today();
    return (
      <div className="next-step">
        <strong>{t.kind || 'Follow-up'}</strong>
        {t.due && <span className={late ? 'late' : 'muted'}>{late ? 'overdue · ' : 'by '}{shortDate(t.due)}</span>}
        {!isFiller(t.reason) && <span className="ns-note">{t.reason}</span>}
      </div>
    );
  };
  const Acts = ({ r }) => (
    <span className="row-acts" onClick={(e) => e.stopPropagation()}>
      {r.calls.length > 0 && (
        <button type="button" className="btn btn-sm btn-ok" onClick={() => r.calls.forEach((t) => called(t, r.name))} aria-label={`Mark ${r.name} as called`}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>Called
        </button>
      )}
      {r.phone ? <a className={`btn btn-sm ${r.calls.length ? 'btn-primary' : 'btn-ghost'}`} href={telHref(r.phone)}>Call</a> : <span className="muted small">No phone</span>}
      {r.phone && <a className="btn btn-sm btn-ghost" href={smsHref(r.phone)}>Text</a>}
      {r.b ? (
        <RemoveLink confirmText={removeText(r.b)} onRemove={async () => { await remove('buyers', r.b.id); say(`${r.b.name} removed.`); }}
          ariaLabel={`Remove ${r.b.name}`} label={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" /></svg>} />
      ) : <><button type="button" className="linkbtn small" onClick={() => makeBuyer(r)}>Make buyer</button>
        <RemoveLink confirmText={`Remove ${r.name} from the call list?`} onRemove={async () => { for (const t of r.calls) await remove('tasks', t.id); say(`${r.name} removed.`); }}
          ariaLabel={`Remove ${r.name}`} label={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" /></svg>} /></>}
    </span>
  );
  const matchLine = (b) => { const n = countMatches(b); return n ? <span className="ok-text">{n} matching listing{n > 1 ? 's' : ''}</span> : null; };
  const statusTag = (b) => (b.status && b.status !== 'Active' ? <> {statusBadge(b)}</> : null);

  return (
    <>
      <PageHead title="Buyers" sub="Who buys, what they want, and who to call."
        actions={<>
          <Btn className="hide-sm" kind="ghost" disabled={!data.buyers.length} onClick={() => exportBuyers(data.buyers)}>Export</Btn>
          <Btn onClick={() => setAddingBuyer(true)}>+ Add a buyer</Btn>
        </>} />

      <JustListed onSend={setPanel} />

      <div className="buyers-bar">
        <input type="search" className="search sm" placeholder="Search buyers…" aria-label="Search buyers" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="chips" role="group" aria-label="Show">
          {[['all', `Everyone ${rows.length}`], ['call', `To call ${toCall}`], ['Active', 'Active'], ['Paused', 'Paused'], ['Done', 'Done']].map(([k, label]) => (
            <button key={k} type="button" className={`chip${show === k ? ' on' : ''}${k === 'call' && toCall ? ' hot' : ''}`} aria-pressed={show === k} onClick={() => setShow(k)}>{label}</button>
          ))}
        </div>
        <span className="bar-end">
          <button type="button" className="linkbtn small" onClick={() => setAddingCall(true)}>+ Add a call</button>
          <span className="view-tog" role="group" aria-label="View">
            <button type="button" className={view === 'list' ? 'on' : ''} aria-pressed={view === 'list'} onClick={() => pickView('list')}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" /></svg>List
            </button>
            <button type="button" className={view === 'cards' ? 'on' : ''} aria-pressed={view === 'cards'} onClick={() => pickView('cards')}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" /></svg>Cards
            </button>
          </span>
        </span>
      </div>

      {!shown.length ? (
        <Card><Empty title={show === 'call' ? 'Nobody to call right now.' : data.buyers.length ? 'No buyers match.' : 'No buyers yet.'}
          action={!data.buyers.length ? <Btn onClick={() => setAddingBuyer(true)}>+ Add a buyer</Btn> : null}>
          {show === 'call' ? 'Matches, price requests and follow-ups show up here. New inquiries are on the Pipeline, Buyers tab.' : data.buyers.length ? 'Try another filter or search.' : "Add the buyers Clay knows, with what they're after, so new cattle get matched to them."}
        </Empty></Card>
      ) : view === 'cards' ? (
        <div className="call-grid">
          {shown.map((r) => (
            <article key={r.key} className={`call-card buyer-card${r.calls.length ? ' needs-call' : ''}`}>
              <div className="li-top">
                {r.b ? <button type="button" className="lead-name" onClick={() => openBuyer(r)}>{r.name}{Number(r.b.rating) ? <span className="stars"> {'★'.repeat(Number(r.b.rating))}</span> : null}</button> : <strong>{r.name}</strong>}
                {r.b ? (r.b.status && r.b.status !== 'Active' ? statusBadge(r.b) : null) : <Badge kind="gray">Not a buyer yet</Badge>}
              </div>
              {r.b && [r.b.buyer_type, r.b.town].filter(Boolean).length > 0 && <p className="muted small">{[r.b.buyer_type, r.b.town].filter(Boolean).join(' · ')}</p>}
              {r.calls.map((t) => <NextStep key={t.id} t={t} />)}
              {r.b && <p className="small"><strong>Wants:</strong> {wants(r.b).join(' · ') || <span className="muted">Not set yet</span>}</p>}
              {r.b && <p className="muted small">{matchLine(r.b) || 'No matches yet'} · {lastTalk(r.b) === 'Not yet' ? 'not talked to yet' : `talked ${lastTalk(r.b).toLowerCase()}`}</p>}
              <div className="card-acts"><Acts r={r} />{r.b && <button type="button" className="linkbtn small" onClick={() => openBuyer(r)}>Open →</button>}</div>
            </article>
          ))}
        </div>
      ) : (
        <Card pad={false}>
          <Table minWidth={980} rows={shown} rowKey={(r) => r.key} onRow={(r) => openBuyer(r)}
            cols={[
              { key: 'name', label: 'Buyer', w: '22%', render: (r) => <TwoLine main={<>{r.b ? <a href={`/admin/buyers/${r.b.id}`} onClick={(e) => { e.preventDefault(); openBuyer(r); }}>{r.name}</a> : r.name}{r.b && Number(r.b.rating) ? <span className="stars"> {'★'.repeat(Number(r.b.rating))}</span> : null}{r.b ? statusTag(r.b) : <> <Badge kind="gray">Not a buyer yet</Badge></>}</>} sub={[r.phone, r.b?.town].filter(Boolean).join(' · ')} /> },
              { key: 'call', label: 'Next step', w: '20%', render: (r) => (r.calls.length ? r.calls.map((t) => <NextStep key={t.id} t={t} />) : <span className="muted small">—</span>) },
              { key: 'wants', label: 'Wants', w: '24%', render: (r) => (r.b ? <TwoLine main={wants(r.b).join(' · ') || <span className="muted">Not set</span>} sub={matchLine(r.b)} /> : '—') },
              { key: 'talk', label: 'Last talked', w: '11%', render: (r) => (r.b ? <span className={/months/.test(lastTalk(r.b)) ? 'warn-text' : ''}>{lastTalk(r.b)}</span> : '—') },
              { key: 'acts', label: '', w: '23%', render: (r) => <Acts r={r} /> },
            ]} />
        </Card>
      )}
      <p className="note">New buyer inquiries are on the <a href="/admin/pipeline?tab=buyers">Pipeline, Buyers tab</a>. Once they're a buyer, they show up here.</p>

      {addingBuyer && <AddBuyer onClose={() => setAddingBuyer(false)} />}
      {panel && <ListingPanel listing={panel} onClose={() => setPanel(null)} />}
      {addingCall && (
        <Modal title="Add a call" onClose={() => setAddingCall(false)}>
          <RecordForm fields={[
              { k: 'buyer_id', label: 'Who to call', req: true, type: 'custom', render: (value, onChange) => <BuyerPicker value={value} onChange={onChange} autoFocus />, hint: 'Pick a buyer or lead, or add someone new.' },
              ...TASK_FIELDS.filter((f) => !['person', 'phone'].includes(f.k)),
            ]} initial={{ kind: 'Follow-up' }} onCancel={() => setAddingCall(false)} submitLabel="Add call"
            onSubmit={async (v) => {
              const b = data.buyers.find((x) => String(x.id) === String(v.buyer_id));
              await create('tasks', { ...v, buyer_id: b?.id || null, person: b?.name || 'Buyer', phone: b?.phone || null });
              say(`${b?.name || 'They'} added to the call list.`); setAddingCall(false);
            }} />
        </Modal>
      )}
    </>
  );
}

// "Just listed": the newest group for sale and the buyers it fits.
function JustListed({ onSend }) {
  const { data, create, say, go } = useAdmin();
  const fresh = data.listings.filter((l) => l.status === 'Available').sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
  if (!fresh) return null;
  const matches = data.buyers.map((b) => ({ b, level: matchLevel(fresh, b) })).filter((m) => m.level).sort((a, b) => ((b.level === 'Strong') - (a.level === 'Strong')) || (buyerRank(b.b) - buyerRank(a.b)));
  if (!matches.length) return null; // nothing to act on
  const onList = new Set(data.tasks.filter((t) => !t.done && t.listing_id === fresh.id).map((t) => t.buyer_id));
  async function addToCalls(b) {
    try {
      await create('tasks', { person: b.name, phone: b.phone, kind: 'Match', reason: `Matches ${fresh.name}${fresh.head ? ` · ${fresh.head} hd` : ''}`, buyer_id: b.id, listing_id: fresh.id });
      say(`${b.name} added to the call list.`);
    } catch (e) { say(e.message, true); }
  }
  return (
    <section className="match-band">
      <div className="mb-head">
        <span className="eyebrow">Just listed</span>
        <h2>{fresh.name}{fresh.head ? ` · ${fresh.head} hd` : ''}</h2>
        <span className="mb-sub">{[fresh.price ? `${fresh.price}${fresh.price_unit ? ` ${fresh.price_unit}` : ''}` : '', fresh.location].filter(Boolean).join(' · ')}</span>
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
      ) : <p className="mb-empty">Fill in buyers' wish lists and matching buyers show up here.</p>}
      {matches.length > 3 && <p className="mb-more">+ {matches.length - 3} more: {matches.slice(3).map((m) => m.b.name).join(', ')}</p>}
      {matches.length > 0 && <div><button type="button" className="btn btn-sm btn-onDark" onClick={() => onSend(fresh)}>Send to buyers…</button></div>}
    </section>
  );
}

function exportBuyers(buyers) {
  downloadCsv(`cowpimpin-buyers-${today()}.csv`,
    ['Name', 'Phone', 'Email', 'Town', 'Status', 'Buyer type', 'Months', 'Needs cattle', 'Need by', 'Kinds of cattle', 'Head min', 'Head max', 'Pays up to (per head)', 'Breeds they like', "Breeds they won't take", 'Anything else', 'Operation', 'Rating', 'Best way to reach', 'Best time', 'Last talked', 'Pays', 'Haul limit (mi)', 'Freight', 'Source', 'Referred by', 'No texts'],
    buyers.map((b) => [b.name, b.phone, b.email, b.town, b.status, b.buyer_type, b.months, b.need_by, b.need_date ? String(b.need_date).slice(0, 10) : '', b.categories, b.head_min, b.head_max, b.max_price, b.breeds_ok, b.breeds_no, b.looking_for, b.operation, b.rating, b.contact_pref, b.best_time, b.last_contact ? String(b.last_contact).slice(0, 10) : '', b.pays, b.haul_limit, b.freight, b.source, b.referrer, b.no_texts ? 'Yes' : '']));
}
