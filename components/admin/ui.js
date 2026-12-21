'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

// ---------- formatting ----------
export const money = (n, cents = false) =>
  n === null || n === undefined || n === '' || Number.isNaN(Number(n))
    ? '—'
    : Number(n).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: cents ? 2 : 0 });
export const num = (n) => (n === null || n === undefined || n === '' ? '—' : Number(n).toLocaleString('en-US'));
export function shortDate(d) {
  if (!d) return '—';
  const s = String(d).slice(0, 10);
  const [y, m, day] = s.split('-').map(Number);
  if (!y) return '—';
  const dt = new Date(y, m - 1, day);
  const opts = { month: 'short', day: 'numeric' };
  if (y !== new Date().getFullYear()) opts.year = 'numeric';
  return dt.toLocaleDateString('en-US', opts);
}
export function ago(ts) {
  if (!ts) return '';
  const s = (Date.now() - new Date(ts).getTime()) / 1000;
  if (s < 90) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} hr ago`;
  if (s < 172800) return 'yesterday';
  return shortDate(String(ts).slice(0, 10));
}
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const telHref = (p) => (p ? `tel:${String(p).replace(/[^\d+]/g, '')}` : undefined);
export const smsHref = (p, body) => (p ? `sms:${String(p).replace(/[^\d+]/g, '')}${body ? `?&body=${encodeURIComponent(body)}` : ''}` : undefined);

// Download rows as a spreadsheet file (opens in Excel, Numbers or Google Sheets).
export function downloadCsv(filename, header, rows) {
  const cell = (c) => `"${String(c ?? '').replace(/"/g, '""')}"`;
  const csv = [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
  a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// ---------- small pieces ----------
const BADGE = {
  green: 'b-green', amber: 'b-amber', gray: 'b-gray', blue: 'b-blue', rust: 'b-rust', purple: 'b-purple',
};
export function Badge({ kind = 'gray', children }) {
  return <span className={`badge ${BADGE[kind] || 'b-gray'}`}>{children}</span>;
}
export const STATUS_KIND = { Available: 'green', Pending: 'amber', Sold: 'gray' };

export function Btn({ kind = 'primary', small, children, className = '', ...rest }) {
  return <button type="button" className={`btn btn-${kind}${small ? ' btn-sm' : ''}${className ? ` ${className}` : ''}`} {...rest}>{children}</button>;
}
export function LinkBtn({ kind = 'primary', small, children, ...rest }) {
  return <a className={`btn btn-${kind}${small ? ' btn-sm' : ''}`} {...rest}>{children}</a>;
}

// Every page but the Dashboard gets "← Back": to the previous screen, or the Dashboard if there isn't one.
export function PageHead({ title, sub, actions, back = true }) {
  const router = useRouter();
  const goBack = () => {
    const inApp = typeof document !== 'undefined' && document.referrer.startsWith(location.origin);
    if (window.history.length > 1 && (inApp || window.history.state)) router.back(); else router.push('/admin');
  };
  return (
    <header className="page-head">
      <div>
        {back && <button type="button" className="crumb back-btn" onClick={goBack} aria-label="Back"><span aria-hidden="true">←</span><span className="back-word"> Back</span></button>}
        <h1>{title}</h1>
        {sub && <p className="muted">{sub}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <nav className="tabs" aria-label="Section views">
      {tabs.map((t) => (
        <button key={t.id} type="button" className={`tab${value === t.id ? ' on' : ''}`} aria-current={value === t.id ? 'page' : undefined} onClick={() => onChange(t.id)}>
          {t.label}{t.count ? <span className="tab-count">{t.count}</span> : null}
        </button>
      ))}
    </nav>
  );
}

export function Card({ title, right, children, className = '', pad = true }) {
  return (
    <section className={`card ${pad ? 'pad' : ''} ${className}`}>
      {(title || right) && (
        <div className={`card-head ${pad ? '' : 'card-head-pad'}`}>
          {title && <h2>{title}</h2>}
          {right && <div className="card-right">{right}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, sub, tone }) {
  return (
    <div className="stat">
      <span className="stat-l">{label}</span>
      <span className={`stat-v ${tone ? `tone-${tone}` : ''}`}>{value}</span>
      {sub && <span className="stat-s">{sub}</span>}
    </div>
  );
}

export function Empty({ title, children, action }) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function Chips({ options, value, onChange }) {
  return (
    <div className="chips">
      {options.map((o) => {
        const id = typeof o === 'string' ? o : o.id;
        const label = typeof o === 'string' ? o : o.label;
        return (
          <button key={id} type="button" className={`chip${value === id ? ' on' : ''}`} onClick={() => onChange(id)}>{label}</button>
        );
      })}
    </div>
  );
}

// Table on wide screens; the same rows as stacked cards on phones.
export function Table({ cols, rows, empty, minWidth = 640, rowKey = (r) => r.id, onRow }) {
  if (!rows.length) return empty || null;
  const click = (r) => (onRow ? (e) => { if (!e.target.closest('button,a,select,input,label')) onRow(r); } : undefined);
  const cell = (c, r) => (c.render ? c.render(r) : r[c.key] ?? '—');
  return (
    <>
      <div className="scroll t-wide">
        <table className="t" style={{ minWidth }}>
          <thead>
            <tr>{cols.map((c) => <th key={c.key} scope="col" style={{ width: c.w }}>{c.label}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={rowKey(r)} className={onRow ? 'clickable' : ''} onClick={click(r)}>
                {cols.map((c, i) => (i === 0 ? <th key={c.key} scope="row">{cell(c, r)}</th> : <td key={c.key}>{cell(c, r)}</td>))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="t-cards">
        {rows.map((r) => (
          <li key={rowKey(r)} className={onRow ? 'clickable' : ''} onClick={click(r)}>
            <div className="tc-main">{cell(cols[0], r)}</div>
            <div className="tc-grid">
              {cols.slice(1).filter((c) => c.label).map((c) => (
                <div key={c.key} className="tc-row"><span className="tc-l">{c.label}</span><span className="tc-v">{cell(c, r)}</span></div>
              ))}
            </div>
            {cols.slice(1).filter((c) => !c.label).map((c) => <div key={c.key} className="tc-act">{cell(c, r)}</div>)}
          </li>
        ))}
      </ul>
    </>
  );
}

export function TwoLine({ main, sub }) {
  return <span className="two"><span className="two-main">{main}</span>{sub ? <span className="two-sub">{sub}</span> : null}</span>;
}

// ---------- modal ----------
export function Modal({ title, onClose, children, wide }) {
  const ref = useRef(null);
  useEffect(() => {
    const prev = document.activeElement;
    const el = ref.current;
    const first = el?.querySelector('input,select,textarea,button:not(.x)');
    first?.focus();
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; prev?.focus?.(); };
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`modal${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button type="button" className="x" aria-label="Close" onClick={onClose}>×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ---------- generic form ----------
// fields: [{ k, label, type: text|number|money|date|select|textarea|check|email|tel, options, req, half, placeholder, hint }]
export function RecordForm({ fields, initial = {}, onSubmit, onCancel, submitLabel = 'Save', danger }) {
  const [v, setV] = useState(() => {
    const o = {};
    for (const f of fields) o[f.k] = initial[f.k] ?? (f.type === 'check' ? false : f.default ?? '');
    return o;
  });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k, val) => setV((p) => ({ ...p, [k]: val }));
  async function submit(e) {
    e.preventDefault();
    for (const f of fields) {
      if (f.req && (v[f.k] === '' || v[f.k] === null || v[f.k] === undefined)) { setErr(`${f.label} is required.`); return; }
    }
    setBusy(true); setErr('');
    const out = {};
    for (const f of fields) if (f.type !== 'section') out[f.k] = !f.when || f.when(v) ? v[f.k] : null; // hidden fields are cleared
    try { await onSubmit(out); } catch (x) { setErr(x.message || 'Could not save.'); setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="form" data-champion-form="off" noValidate>
      <div className="form-grid">
        {fields.filter((f) => !f.when || f.when(v)).map((f) => <Field key={f.k} f={f} value={v[f.k]} onChange={(val) => set(f.k, val)} />)}
      </div>
      {err && <p className="form-err" role="alert">{err}</p>}
      <div className="form-actions">
        {danger}
        <span className="spacer" />
        {onCancel && <Btn kind="ghost" onClick={onCancel}>Cancel</Btn>}
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : submitLabel}</button>
      </div>
    </form>
  );
}

// Splits a saved "A, B" list into its parts.
export const listOf = (v) => String(v || '').split(',').map((x) => x.trim()).filter(Boolean);

export function Field({ f, value, onChange }) {
  const id = `f-${f.k}`;
  const cls = `field${f.half ? ' half' : ''}${f.type === 'check' ? ' check' : ''}`;
  if (f.type === 'custom') {
    return <div className={`${cls} pick`}><span className="field-l">{f.label}{f.req && <em aria-hidden="true"> *</em>}</span>{f.render(value, onChange)}{f.hint && <small>{f.hint}</small>}</div>;
  }
  if (f.type === 'section') {
    return <div className="form-sec"><span>{f.label}</span>{f.hint && <small>{f.hint}</small>}</div>;
  }
  if (f.type === 'chips' || f.type === 'seg') {
    // chips: pick any number (saved as "A, B"). seg: pick one; tap again to clear.
    const multi = f.type === 'chips';
    const picked = multi ? listOf(value) : [value].filter(Boolean);
    const opts = f.options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
    const tap = (o) => {
      if (multi) {
        const next = picked.includes(o) ? picked.filter((x) => x !== o) : [...picked, o];
        onChange(opts.map((x) => x.value).filter((x) => next.includes(x)).join(', '));
      } else onChange(String(value) === String(o) && f.blank !== false ? '' : o);
    };
    return (
      <div className={`${cls} pick`} role="group" aria-labelledby={`${id}-l`}>
        <span className="field-l" id={`${id}-l`}>{f.label}{f.req && <em aria-hidden="true"> *</em>}</span>
        <div className={`chips${f.type === 'seg' ? ' seg' : ''}`}>
          {opts.map((o) => {
            const on = multi ? picked.includes(o.value) : String(value) === String(o.value);
            return <button key={o.value} type="button" className={`chip${on ? ' on' : ''}`} aria-pressed={on} onClick={() => tap(o.value)}>{o.label}</button>;
          })}
        </div>
        {f.hint && <small>{f.hint}</small>}
      </div>
    );
  }
  if (f.type === 'check') {
    return (
      <label className={cls} htmlFor={id}>
        <input id={id} type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} />
        <span>{f.label}{f.hint && <small>{f.hint}</small>}</span>
      </label>
    );
  }
  let control;
  const common = { id, value: value ?? '', onChange: (e) => onChange(e.target.value), placeholder: f.placeholder, required: f.req };
  if (f.type === 'select') {
    control = (
      <select {...common}>
        {f.blank !== false && <option value="">{f.blankLabel || 'Choose…'}</option>}
        {f.options.map((o) => (typeof o === 'string' ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
      </select>
    );
  } else if (f.type === 'textarea') {
    control = <textarea rows={f.rows || 3} {...common} />;
  } else {
    const type = { number: 'text', money: 'text', date: 'date', email: 'email', tel: 'tel', password: 'password' }[f.type] || 'text';
    const mode = f.type === 'number' || f.type === 'money' ? 'decimal' : undefined;
    control = <input type={type} inputMode={mode} autoComplete={f.type === 'password' ? 'new-password' : 'off'} list={f.suggest ? `${id}-list` : undefined} {...common} />;
    if (f.suggest) control = <>{control}<datalist id={`${id}-list`}>{f.suggest.map((x) => <option key={x} value={x} />)}</datalist></>;
  }
  return (
    <label className={cls} htmlFor={id}>
      <span className="field-l">{f.label}{f.req && <em aria-hidden="true"> *</em>}</span>
      {control}
      {f.hint && <small>{f.hint}</small>}
    </label>
  );
}

// ---------- toast ----------
export function Toast({ msg }) {
  if (!msg) return null;
  return <div className={`toast ${msg.bad ? 'bad' : ''}`} role="status">{msg.text}</div>;
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch {} ta.remove(); return ok;
  }
}

// "Remove" on a list row: asks first (saying what happens to their records), then deletes.
export function RemoveLink({ confirmText, onRemove, label = 'Remove', ariaLabel }) {
  return (
    <button type="button" className="linkbtn danger-link small" aria-label={ariaLabel} title={ariaLabel} onClick={async (e) => {
      e.stopPropagation();
      if (await ask(confirmText)) await onRemove();
    }}>{label}</button>
  );
}

// Branded "are you sure?" box, centered on screen. Use anywhere: if (await ask('Delete this note?')) …
// A string like "Remove Joe? Their notes go too." becomes the title "Remove Joe?" and one line under it.
export function ask(opts) {
  const o = typeof opts === 'string' ? splitAsk(opts) : { ...opts };
  if (typeof window === 'undefined') return Promise.resolve(false);
  return new Promise((resolve) => window.dispatchEvent(new CustomEvent('cp-ask', { detail: { ...o, resolve } })));
}
function splitAsk(text) {
  const i = text.indexOf('?');
  const title = i > 0 ? text.slice(0, i + 1) : text;
  const body = i > 0 ? text.slice(i + 1).trim() : '';
  const verb = (title.match(/^(Remove|Delete|Disconnect|Make|Add|Turn)\b/) || [])[1];
  return { title, body, ok: verb || 'OK', danger: /^(Remove|Delete|Disconnect)$/.test(verb || '') };
}

export function AskHost() {
  const [q, setQ] = useState(null);
  const okRef = useRef(null);
  useEffect(() => {
    const on = (e) => setQ(e.detail);
    window.addEventListener('cp-ask', on);
    return () => window.removeEventListener('cp-ask', on);
  }, []);
  useEffect(() => {
    if (!q) return undefined;
    okRef.current?.focus();
    const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); done(false); } };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!q) return null;
  function done(v) { q.resolve(v); setQ(null); }
  return (
    <div className="ask-back" onMouseDown={(e) => { if (e.target === e.currentTarget) done(false); }}>
      <div className="ask" role="alertdialog" aria-modal="true" aria-labelledby="ask-t" aria-describedby={q.body ? 'ask-b' : undefined}>
        <h2 id="ask-t">{q.title}</h2>
        {q.body && <p id="ask-b">{q.body}</p>}
        <div className="ask-acts">
          <button type="button" className="btn btn-ghost" onClick={() => done(false)}>{q.cancel || 'Cancel'}</button>
          <button type="button" ref={okRef} className={`btn ${q.danger ? 'btn-go-danger' : 'btn-primary'}`} onClick={() => done(true)}>{q.ok || 'OK'}</button>
        </div>
      </div>
    </div>
  );
}

// "Dec 3 – Dec 8", or one date when it ran a single day.
export function dateRange(a, b) {
  const x = a ? String(a).slice(0, 10) : ''; const y = b ? String(b).slice(0, 10) : '';
  if (!x) return '—';
  return y && y !== x ? `${shortDate(x)} – ${shortDate(y)}` : shortDate(x);
}
