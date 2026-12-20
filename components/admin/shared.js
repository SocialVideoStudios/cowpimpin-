'use client';
import { useState } from 'react';
import { useAdmin } from './store';
import { Modal, RecordForm, Badge, STATUS_KIND, Btn, today, shortDate, copyText, ask } from './ui';
import { LISTING_FIELDS, BROKER_LISTING_FIELDS } from './forms';

// Where Clay adds and edits listings.
export const HY_MANAGE = 'https://herdyard.com';

// Tap the badge to change Available / Pending / Sold.
export function StatusPicker({ listing }) {
  const { update, say } = useAdmin();
  const [open, setOpen] = useState(false);
  async function pick(s) {
    setOpen(false);
    if (s === listing.status) return;
    const patch = { status: s };
    if (s === 'Sold') { patch.sold_date = today(); patch.still_posted = true; }
    if (s !== 'Sold') { patch.sold_date = null; patch.still_posted = false; }
    try {
      await update('listings', listing.id, patch);
      say(s === 'Sold' ? 'Marked sold. Remember to pull the posts.' : `Marked ${s.toLowerCase()}.`);
    } catch (e) { say(e.message, true); }
  }
  if (!open) {
    return (
      <button type="button" className={`badge badge-btn b-${STATUS_KIND[listing.status] || 'gray'}`} aria-haspopup="true" aria-label={`Status: ${listing.status}. Change status`} onClick={() => setOpen(true)}>
        {listing.status}{listing.status === 'Sold' && listing.sold_date ? ` · ${shortDate(listing.sold_date)}` : ''}
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
      </button>
    );
  }
  return (
    <span className="picker" role="group" aria-label="Change status">
      {['Available', 'Pending', 'Sold'].map((s) => (
        <button key={s} type="button" className={`badge badge-btn b-${STATUS_KIND[s]}${s === listing.status ? ' cur' : ''}`} onClick={() => pick(s)}>{s}</button>
      ))}
    </span>
  );
}

const COPY_KEYS = ['name', 'category', 'breed', 'price_unit', 'bred_to', 'calving', 'details', 'age', 'reg_assoc', 'notes', 'location'];

// Add or edit a listing. When adding, it can start from a copy of a past listing.
export function ListingEditor({ listing, prefill, onClose, onSaved }) {
  if (listing?.hy_id) return <HyListingEditor listing={listing} onClose={onClose} />;
  const { data, create, update, remove, say } = useAdmin();
  const editing = Boolean(listing);
  const [from, setFrom] = useState(prefill ? 'blank' : 'blank');
  const [copyId, setCopyId] = useState('');
  const [formKey, setFormKey] = useState(0);
  const base = listing || prefill || {};
  const source = !editing && from === 'copy' && copyId ? data.listings.find((l) => String(l.id) === String(copyId)) : null;
  const initial = source ? Object.fromEntries(COPY_KEYS.map((k) => [k, source[k]])) : base;

  async function save(v) {
    const row = editing ? await update('listings', listing.id, v) : await create('listings', v);
    say(editing ? 'Listing saved.' : 'Listing added.');
    onSaved?.(row);
    onClose();
  }
  async function del() {
    if (!(await ask(`Delete "${listing.name}"? This can't be undone.`))) return;
    try { await remove('listings', listing.id); say('Listing deleted.'); onClose(); } catch (e) { say(e.message, true); }
  }

  return (
    <Modal title={editing ? 'Edit listing' : 'Add a listing'} onClose={onClose} wide>
      {!editing && data.listings.length > 0 && (
        <div className="startfrom">
          <div className="opt-row" role="radiogroup" aria-label="Start from">
            <label className={`opt${from === 'blank' ? ' on' : ''}`}><input type="radio" name="from" checked={from === 'blank'} onChange={() => { setFrom('blank'); setFormKey((k) => k + 1); }} /><span><strong>Start blank</strong><small>Fill in every field</small></span></label>
            <label className={`opt${from === 'copy' ? ' on' : ''}`}><input type="radio" name="from" checked={from === 'copy'} onChange={() => setFrom('copy')} /><span><strong>Copy a past listing</strong><small>Change only what is different</small></span></label>
          </div>
          {from === 'copy' && (
            <label className="field">
              <span className="field-l">Copy from</span>
              <select value={copyId} onChange={(e) => { setCopyId(e.target.value); setFormKey((k) => k + 1); }}>
                <option value="">Choose a listing…</option>
                {data.listings.map((l) => <option key={l.id} value={l.id}>{l.name} · {l.head ?? '?'} hd · {shortDate(String(l.created_at).slice(0, 10))}</option>)}
              </select>
            </label>
          )}
          {source && <p className="note">Breed, category, bred-to, calving window and the write-up were copied. Check head count, price and location.</p>}
        </div>
      )}
      <RecordForm key={formKey} fields={LISTING_FIELDS} initial={initial} onSubmit={save} onCancel={onClose}
        submitLabel={editing ? 'Save listing' : 'Add listing'}
        danger={editing ? <Btn kind="danger" onClick={del}>Delete</Btn> : null} />
    </Modal>
  );
}

export function listingLink(l) {
  return l.herdyard_url || `${location.origin}/#cattle`;
}

export async function copyListingLink(l, say) {
  const ok = await copyText(listingLink(l));
  say(ok ? (l.herdyard_url ? 'Listing link copied.' : 'No HerdYard link saved yet, so the website listings link was copied.') : 'Could not copy.', !ok);
}

// A listing that comes from HerdYard. HerdYard owns the listing itself; the team adds
// the broker details here (category for matching, status, breeding info, notes).
function HyListingEditor({ listing: l, onClose }) {
  const { update, say } = useAdmin();
  async function save(v) {
    await update('listings', l.id, v);
    say('Saved.');
    onClose();
  }
  const facts = [l.head ? `${l.head} hd` : '', l.breed, l.location, l.lot ? `Lot ${l.lot}` : ''].filter(Boolean).join(' · ');
  return (
    <Modal title="Listing" onClose={onClose} wide>
      <div className="hy-card">
        {l.image && <img src={l.image} alt="" className="hy-img" loading="lazy" onError={(e) => { e.currentTarget.style.display = 'none'; }} />}
        <div className="hy-info">
          <div className="hy-top"><strong>{l.name}</strong>{l.hy_removed ? <Badge kind="rust">Off HerdYard</Badge> : <Badge kind="green">On HerdYard</Badge>}</div>
          <span className="hy-price">{l.price}{l.price_unit ? ` ${l.price_unit}` : ''}</span>
          {facts && <span className="muted small block">{facts}</span>}
          {l.photos ? <span className="muted small block">{l.photos} photo{l.photos === 1 ? '' : 's'}</span> : null}
          {l.details && <p className="small hy-desc">{l.details}</p>}
          <div className="btn-row">
            {l.herdyard_url && <a className="btn btn-ghost btn-sm" href={l.herdyard_url} target="_blank" rel="noopener noreferrer">View on HerdYard ↗</a>}
            <a className="btn btn-ghost btn-sm" href={HY_MANAGE} target="_blank" rel="noopener noreferrer">Edit in HerdYard ↗</a>
          </div>
        </div>
      </div>
      <p className="note">Name, price, head count, photos and the write-up come from HerdYard. Change them there and they update here. The details below are just for the team.</p>
      <RecordForm fields={BROKER_LISTING_FIELDS} initial={l} onSubmit={save} onCancel={onClose} submitLabel="Save details" />
    </Modal>
  );
}
