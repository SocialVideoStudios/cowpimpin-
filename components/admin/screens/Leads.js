'use client';
// Leads: everyone who reaches out (buyers, sellers, and buyers someone sent Clay's way).
// Clay calls them, then makes them a client. Their referrer follows them to the sale and the fee.
import { useState } from 'react';
import { useAdmin, findDuplicate, leadMatches, FINDERS_FEE } from '../store';
import { PageHead, Badge, Btn, Modal, RecordForm, ago, telHref, smsHref, downloadCsv, today, ask } from '../ui';
import { LEAD_FIELDS, BUYER_QUICK_FIELDS, SELLER_FIELDS } from '../forms';
import { HY_MANAGE } from '../shared';

const STAGES = [
  { id: 'New', label: 'Lead', hint: 'Not called yet' },
  { id: 'Called', label: 'Contacted', hint: 'Talking to them' },
  { id: 'Won', label: 'Client', hint: 'Now a buyer or seller' },
  { id: 'Lost', label: 'Passed', hint: 'Not a fit' },
];
const STAGE_LABEL = { New: 'Lead', Called: 'Contacted', Won: 'Client', Lost: 'Passed' };
const SHOW = 12; // Client and Passed only show the latest few
const STAGE_TONE = { New: 'rust', Called: 'amber', Won: 'green', Lost: 'gray' };
const hasRef = (l) => l.referrer && !/^(none|no|n\/a)?$/i.test(String(l.referrer).trim());
const clientId = (l) => (l.kind === 'Seller' ? l.seller_id : l.buyer_id);

export default function Leads() {
  const { data, create, update, remove, say } = useAdmin();
  const [kind, setKind] = useState('All');
  const [edit, setEdit] = useState(null);
  const [convert, setConvert] = useState(null);
  const [drag, setDrag] = useState(null);
  const [over, setOver] = useState(null);
  const [more, setMore] = useState({});

  const ofKind = data.leads.filter((l) => kind === 'All' || (l.kind || 'Buyer') === kind);

  // Dropping a card in a column: making someone a client asks for their details first.
  async function moveTo(l, status) {
    if (!l || l.status === status) return;
    if (status === 'Won' && !clientId(l)) { setConvert({ lead: l, dup: findDuplicate((l.kind || 'Buyer') === 'Seller' ? data.sellers : data.buyers, l) }); return; }
    const msg = { New: `${l.name} moved back to Lead.`, Called: `${l.name} marked contacted.`, Won: `${l.name} is a client.`, Lost: `${l.name} passed.` }[status];
    await setStatus(l, status, msg);
  }

  async function setStatus(l, status, msg) {
    try { await update('leads', l.id, { status }); say(msg); } catch (e) { say(e.message, true); }
  }

  return (
    <>
      <PageHead title="Leads" sub="Everyone who reaches out: buyers, sellers, and people sent Clay's way. Call them, then make them a client."
        actions={<>
          <Btn kind="ghost" disabled={!data.leads.length} onClick={() => exportLeads(data.leads)}>Export</Btn>
          <Btn onClick={() => setEdit({})}>+ Add a lead</Btn>
        </>} />

      <div className="bar-row">
        <div className="chips" role="group" aria-label="Show">
          {['All', 'Buyer', 'Seller'].map((k) => <button key={k} type="button" className={`chip${kind === k ? ' on' : ''}`} aria-pressed={kind === k} onClick={() => setKind(k)}>{k === 'All' ? 'Everyone' : `${k}s`}</button>)}
        </div>
        <span className="muted small">Drag a card to the next column, or use its buttons. Seller clients also show on the <a href="/admin/pipeline">Pipeline</a>.</span>
      </div>

      <div className="pl-scroll" role="region" aria-label="Leads board" tabIndex={0}>
        <div className="pl-board leads-board">
          {STAGES.map((st) => {
            const all = ofKind.filter((l) => l.status === st.id);
            const capped = ['Won', 'Lost'].includes(st.id) && !more[st.id] ? all.slice(0, SHOW) : all;
            return (
              <section key={st.id} className={`pl-col st-${st.id.toLowerCase()}${over === st.id ? ' over' : ''}`}
                onDragOver={(e) => { if (drag) { e.preventDefault(); setOver(st.id); } }}
                onDragLeave={() => setOver((o) => (o === st.id ? null : o))}
                onDrop={(e) => { e.preventDefault(); setOver(null); const l = data.leads.find((x) => x.id === drag); setDrag(null); moveTo(l, st.id); }}>
                <header className="pl-head"><span className="pl-group">{st.hint}</span><span className="pl-title">{st.label}<span className="pl-n">{all.length}</span></span></header>
                <div className="pl-cards">
                  {capped.map((l) => <LeadCard key={l.id} l={l} dragging={drag === l.id} onDrag={setDrag} onEdit={() => setEdit(l)} onMove={(s2) => moveTo(l, s2)} />)}
                  {all.length > capped.length && <button type="button" className="linkbtn" onClick={() => setMore((m) => ({ ...m, [st.id]: true }))}>Show {all.length - capped.length} more</button>}
                  {!all.length && <div className="pl-empty">{st.id === 'New' ? 'Website forms land here.' : 'Drop here'}</div>}
                </div>
              </section>
            );
          })}
        </div>
      </div>

      <p className="note">Questions from a HerdYard listing's cart or contact button go to HerdYard. Check them in <a href={HY_MANAGE} target="_blank" rel="noopener noreferrer">HerdYard ↗</a> and add the good ones here.</p>

      {edit && (
        <Modal title={edit.id ? 'Lead' : 'Add a lead'} onClose={() => setEdit(null)}>
          <RecordForm fields={[...LEAD_FIELDS, ...(edit.id ? [{ k: 'status', label: 'Stage', type: 'seg', options: ['New', 'Called', 'Won', 'Lost'].map((x) => ({ value: x, label: STAGE_LABEL[x] })) }] : [])]}
            initial={edit.id ? { ...edit, kind: edit.kind || 'Buyer' } : { kind: 'Buyer', referrer: 'None', status: 'New' }} onCancel={() => setEdit(null)} submitLabel="Save lead"
            danger={edit.id ? <Btn kind="danger" onClick={async () => { if ((await ask(`Delete the lead for ${edit.name}? Use this for spam or mistakes. To keep a record, choose Passed instead. This can't be undone.`))) { await remove('leads', edit.id); say('Lead deleted.'); setEdit(null); } }}>Delete lead</Btn> : null}
            onSubmit={async (v) => {
              if (edit.id) await update('leads', edit.id, v); else await create('leads', v);
              say('Lead saved.'); setEdit(null);
            }} />
        </Modal>
      )}
      {convert && <MakeClient lead={convert.lead} dup={convert.dup} onClose={() => setConvert(null)} />}
    </>
  );
}

function LeadCard({ l, dragging, onDrag, onEdit, onMove }) {
  const { data } = useAdmin();
  const k = l.kind || 'Buyer';
  const m = k === 'Buyer' && (l.status === 'New' || l.status === 'Called') ? leadMatches(l, data.listings) : [];
  const what = [l.head ? `${l.head} head` : '', l.weight ? `~${l.weight}` : '', l.categories, l.town].filter(Boolean).join(' · ');
  const cid = clientId(l);
  const phone = l.phone || l.referrer_phone;
  return (
    <article className={`pl-card${dragging ? ' dragging' : ''}`} draggable
      onDragStart={(e) => { onDrag(l.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(l.id)); }}
      onDragEnd={() => onDrag(null)}>
      <div className="li-top"><button type="button" className="pl-name" onClick={onEdit}>{l.name}</button><Badge kind={k === 'Seller' ? 'purple' : 'blue'}>{k}</Badge></div>
      {what && <p className="small"><strong>{what}</strong></p>}
      {l.wants && <p className="muted small clamp3">{l.wants}</p>}
      <p className="muted small">{[l.source, ago(l.created_at)].filter(Boolean).join(' · ')}</p>
      {hasRef(l) && <p className="ref-line">Referred by <strong>{l.referrer}</strong></p>}
      {m.length > 0 && <p className="match-hint">Matches: {m.map((x) => x.name).join(', ')}</p>}
      {cid && l.status !== 'Won' && <p className="small ok-text">Already a {k.toLowerCase()} on file.</p>}
      <div className="pl-foot">
        {l.status === 'Won' ? (
          cid ? <a className="pl-next" href={k === 'Seller' ? '/admin/pipeline' : `/admin/buyers/${cid}`}>{k === 'Seller' ? 'On the pipeline →' : 'Open buyer →'}</a> : null
        ) : l.status === 'Lost' ? (
          <button type="button" className="pl-next" onClick={() => onMove('New')}>Bring back</button>
        ) : (
          <>
            <span className="pl-acts">
              {phone && <a href={telHref(phone)}>Call{!l.phone ? ` ${l.referrer.split(' ')[0]}` : ''}</a>}
              {l.phone && <a href={smsHref(l.phone)}>Text</a>}
              <button type="button" className="linkbtn muted-link" onClick={() => onMove('Lost')}>Pass</button>
            </span>
            {l.status === 'New'
              ? <button type="button" className="pl-next" onClick={() => onMove('Called')}>Contacted →</button>
              : <button type="button" className="pl-next" onClick={() => onMove('Won')}>{cid ? 'Mark client →' : `Make ${k.toLowerCase()} →`}</button>}
          </>
        )}
      </div>
    </article>
  );
}

// "Make buyer" / "Make seller": a short form filled in from the lead, with a check for someone already on file.
export function MakeClient({ lead: l, dup, onClose, onDone }) {
  const { create, update, say } = useAdmin();
  const seller = (l.kind || 'Buyer') === 'Seller';
  async function link(id, name) {
    await update('leads', l.id, seller ? { seller_id: id, status: 'Won' } : { buyer_id: id, status: 'Won' });
    say(`${l.name} linked to ${name}. They're a client.`); onDone?.(id); onClose();
  }
  const initial = seller
    ? { name: l.name, phone: l.phone, email: l.email, town: l.town, notes: [l.head ? `${l.head} head` : '', l.weight ? `~${l.weight}` : '', l.wants].filter(Boolean).join(', ') }
    : { name: l.name, phone: l.phone, town: l.town, categories: l.categories, status: 'Active',
        ...(l.head ? { head_min: Math.max(1, Math.round(l.head * 0.75)), head_max: Math.round(l.head * 1.25) } : {}) };
  const fields = seller ? SELLER_FIELDS : BUYER_QUICK_FIELDS;
  return (
    <Modal title={seller ? 'Make them a seller' : 'Make them a buyer'} onClose={onClose}>
      {dup ? (
        <div className="dup-box">
          <p><strong>{dup.name}</strong> is already a {seller ? 'seller' : 'buyer'}{dup.phone ? ` (${dup.phone})` : ''}. Same person?</p>
          <Btn onClick={() => link(dup.id, dup.name)}>Yes, link to {dup.name.split(' ')[0]}</Btn>
          <span className="muted small"> or add them as someone new below.</span>
        </div>
      ) : <p className="muted small">Filled in from the lead. Fix anything, then save.{!seller && ' Their wish list is what matches them to new cattle.'}</p>}
      {hasRef(l) && <p className="ref-line">{l.referrer} referred them, so the ${FINDERS_FEE}/hd finder's fee stays tied to them.</p>}
      <RecordForm fields={fields} initial={initial} onCancel={onClose} submitLabel={seller ? 'Add seller' : 'Add buyer'}
        onSubmit={async (v) => {
          if (seller) {
            const s = await create('sellers', v);
            await update('leads', l.id, { seller_id: s.id, status: 'Won' });
            say(`${s.name} is a seller now. List their cattle in HerdYard when ready.`); onDone?.(s.id);
          } else {
            const b = await create('buyers', { email: l.email || null, source: l.source || 'Website', referrer: hasRef(l) ? l.referrer : 'None', looking_for: l.wants || null, pays: 'New', ...v });
            await update('leads', l.id, { buyer_id: b.id, status: 'Won' });
            say(`${b.name} is a buyer now. They'll show up in matches and when you record a sale.`); onDone?.(b.id);
          }
          onClose();
        }} />
    </Modal>
  );
}

function exportLeads(leads) {
  downloadCsv(`cowpimpin-leads-${today()}.csv`,
    ['Type', 'Name', 'Phone', 'Email', 'Wants / has', 'Kind', 'Head', 'Weight', 'Where', 'Source', 'Referred by', 'Referrer phone', 'Stage', 'Date'],
    leads.map((l) => [l.kind || 'Buyer', l.name, l.phone, l.email, l.wants, l.categories, l.head, l.weight, l.town, l.source, l.referrer, l.referrer_phone, STAGE_LABEL[l.status] || l.status, String(l.created_at).slice(0, 10)]));
}
