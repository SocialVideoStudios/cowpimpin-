'use client';
import { useEffect, useState } from 'react';
import { useAdmin, api, byId } from '../store';
import { PageHead, Tabs, Card, Table, TwoLine, Badge, Btn, Empty, Modal, RecordForm, Chips, ago, copyText, today } from '../ui';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function Settings({ onSignOut }) {
  const { user } = useAdmin();
  const initial = typeof window !== 'undefined' ? new URLSearchParams(location.search).get('tab') : null;
  const [tab, setTab] = useState(['morning', 'terms', 'team', 'me'].includes(initial) ? initial : 'morning');
  return (
    <>
      <PageHead title="Settings" sub="Clay's morning text, the standard deal terms and team logins." />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'morning', label: 'Morning text' }, { id: 'terms', label: 'Deal terms' }, { id: 'team', label: 'Team & logins' }, { id: 'me', label: 'My account' }]} />
      {tab === 'morning' && <Morning />}
      {tab === 'terms' && <Terms />}
      {tab === 'team' && <Team />}
      {tab === 'me' && <Me user={user} onSignOut={onSignOut} />}
    </>
  );
}

export function morningMessage(data, cfg) {
  const t = today();
  const tasks = data.tasks.filter((x) => !x.done);
  const leads = data.leads.filter((x) => x.status === 'New');
  const calls = [...tasks.map((x) => `${x.person}${x.reason ? ` (${x.reason.toLowerCase()})` : ''}`), ...leads.map((x) => `${x.name} (new lead)`)];
  const deposits = data.deals.filter((d) => d.stage === 'Deposit' && !d.deposit_paid);
  const sellerOwed = data.purchases.filter((p) => !p.seller_paid && p.due_on && String(p.due_on).slice(0, 10) <= t);
  const loads = data.loads.filter((l) => String(l.pickup_date || '').slice(0, 10) === t && l.status !== 'Delivered');
  const deals = byId(data.deals);
  const subs = data.submissions.filter((s) => s.status === 'New');
  const parts = ["Mornin' Clay. Here's today:"];
  if (cfg.calls) parts.push(calls.length ? `Calls: ${calls.length}. Start with ${calls.slice(0, 2).join(' and ')}${calls.length > 2 ? `, +${calls.length - 2} more` : ''}.` : 'Calls: nobody on the list.');
  if (cfg.money && (deposits.length || sellerOwed.length)) parts.push(`Money: ${[deposits.length ? `${deposits.length} deposit${deposits.length > 1 ? 's' : ''} due (${deposits.map((d) => d.title).join(', ')})` : '', sellerOwed.length ? `${sellerOwed.length} seller payment${sellerOwed.length > 1 ? 's' : ''} due` : ''].filter(Boolean).join('; ')}.`);
  if (cfg.loads && loads.length) parts.push(`Loads: ${loads.map((l) => `${deals.get(l.deal_id)?.title || 'load'}${l.pickup_time ? ` at ${l.pickup_time}` : ''}${l.trucker ? ` with ${l.trucker}` : ''}`).join('; ')}.`);
  if (cfg.sellers && subs.length) parts.push(`New: ${subs.length} seller${subs.length > 1 ? 's' : ''} sent in cattle.`);
  if (cfg.market && data.market_prices[0]) parts.push(`Market: ${data.market_prices[0].class} ${data.market_prices[0].price_range || ''}.`);
  return parts.join('\n\n');
}

function Morning() {
  const { data, settings, saveSetting, say, user } = useAdmin();
  const [cfg, setCfg] = useState(settings.morning_text || {});
  const canEdit = user.role !== 'staff';
  const msg = morningMessage(data, cfg);
  const toggleDay = (d) => setCfg((c) => ({ ...c, days: (c.days || []).includes(d) ? c.days.filter((x) => x !== d) : [...(c.days || []), d] }));
  const chk = (k, label) => (
    <label className="field check"><input type="checkbox" checked={!!cfg[k]} disabled={!canEdit} onChange={(e) => setCfg({ ...cfg, [k]: e.target.checked })} /><span>{label}</span></label>
  );
  return (
    <div className="row">
      <Card className="grow" title="Clay's morning text" right={<Badge kind={cfg.on ? 'green' : 'gray'}>{cfg.on ? 'On' : 'Off'}</Badge>}>
        <p className="muted">One text with his whole day, so he never has to open the admin.</p>
        <div className="info small">Sending texts automatically needs a texting service (like Twilio) connected to the site. Until then, the message is built here every morning: copy it and text it to Clay, or ask about connecting a texting service.</div>
        <div className="form-grid">
          <label className="field half"><span className="field-l">Send to</span><input value={cfg.phone || ''} disabled={!canEdit} onChange={(e) => setCfg({ ...cfg, phone: e.target.value })} /></label>
          <label className="field half"><span className="field-l">Time</span><select value={cfg.time || '6:00 AM'} disabled={!canEdit} onChange={(e) => setCfg({ ...cfg, time: e.target.value })}>{['5:30 AM', '6:00 AM', '6:30 AM', '7:00 AM'].map((t) => <option key={t}>{t}</option>)}</select></label>
        </div>
        <div className="field"><span className="field-l">Days</span><div className="chips">{DAYS.map((d) => <button key={d} type="button" disabled={!canEdit} className={`chip${(cfg.days || []).includes(d) ? ' on' : ''}`} onClick={() => toggleDay(d)}>{d}</button>)}</div></div>
        <div className="field"><span className="field-l">Include</span>
          {chk('calls', 'Buyers to call')}{chk('money', 'Deposits and payments due')}{chk('loads', 'Loads going out today')}{chk('sellers', 'New seller submissions')}{chk('market', 'Latest market price')}
        </div>
        {chk('on', 'Morning text is on')}
        {canEdit && <div><Btn onClick={async () => { try { await saveSetting('morning_text', cfg); say('Morning text settings saved.'); } catch (e) { say(e.message, true); } }}>Save settings</Btn></div>}
      </Card>
      <Card className="narrow" title="Today's message">
        <div className="sms">{msg}</div>
        <div className="btn-row">
          <Btn onClick={async () => { const ok = await copyText(msg); say(ok ? 'Copied.' : 'Could not copy.', !ok); }}>Copy message</Btn>
          {cfg.phone && <a className="btn btn-ghost" href={`sms:${String(cfg.phone).replace(/[^\d+]/g, '')}?&body=${encodeURIComponent(msg)}`}>Open in Messages</a>}
        </div>
      </Card>
    </div>
  );
}

function Terms() {
  const { settings, saveSetting, say, user } = useAdmin();
  const [t, setT] = useState(settings.deal_terms || {});
  const [papers, setPapers] = useState((settings.paperwork_checklist || []).join('\n'));
  const canEdit = user.role !== 'staff';
  const f = (k, label, ph) => (
    <label className="field"><span className="field-l">{label}</span><input value={t[k] || ''} placeholder={ph} disabled={!canEdit} onChange={(e) => setT({ ...t, [k]: e.target.value })} /></label>
  );
  return (
    <div className="row">
      <Card className="grow" title="Standard deal terms" right={<span className="muted small">Shown on every deal</span>}>
        <p className="muted">Laura and Clay write these once so nobody has to remember them on the phone.</p>
        {f('deposit', 'Deposit', '__% at handshake, balance on delivery')}
        {f('weighing', 'Weighing and shrink', 'Pay weight at [where], __% pencil shrink')}
        {f('death_loss', 'Death loss in transit', 'Who covers it until the cattle are unloaded')}
        {f('pickup', 'Pickup window', 'Within __ days of the deal')}
        {f('paperwork', 'Paperwork', "Health papers as the buyer's state requires")}
        {canEdit && <div><Btn onClick={async () => { try { await saveSetting('deal_terms', t); say('Deal terms saved.'); } catch (e) { say(e.message, true); } }}>Save terms</Btn></div>}
      </Card>
      <Card className="narrow" title="Paperwork checklist">
        <p className="muted small">One item per line. Every new deal gets this checklist.</p>
        <label className="field"><span className="field-l">Checklist</span><textarea rows={7} value={papers} disabled={!canEdit} onChange={(e) => setPapers(e.target.value)} /></label>
        {canEdit && <div><Btn kind="ghost" onClick={async () => { try { await saveSetting('paperwork_checklist', papers.split('\n').map((s) => s.trim()).filter(Boolean)); say('Checklist saved.'); } catch (e) { say(e.message, true); } }}>Save checklist</Btn></div>}
      </Card>
    </div>
  );
}

function Team() {
  const { user, say } = useAdmin();
  const [rows, setRows] = useState(null);
  const [adding, setAdding] = useState(false);
  const [reset, setReset] = useState(null);
  const owner = user.role === 'owner';
  async function load() { try { const r = await api('/api/team'); setRows(r.rows); } catch (e) { say(e.message, true); } }
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <div className="bar-row"><p className="muted">Each person signs in with their own email and password. {owner ? 'Only you (the owner) can add people or reset passwords.' : 'Ask the owner to add people or reset passwords.'}</p>{owner && <Btn onClick={() => setAdding(true)}>+ Add a team member</Btn>}</div>
      <Card pad={false}>
        <Table minWidth={640} rows={rows || []} empty={<Empty title={rows ? 'Nobody yet.' : 'Loading…'} />}
          cols={[
            { key: 'name', label: 'Name', w: '28%', render: (r) => <TwoLine main={`${r.name}${r.id === user.id ? ' (you)' : ''}`} sub={r.email} /> },
            { key: 'role', label: 'Role', w: '20%', render: (r) => (owner && r.role !== 'owner'
              ? <select aria-label={`Role for ${r.name}`} value={r.role} onChange={async (e) => { try { await api(`/api/team/${r.id}`, { method: 'PATCH', body: { role: e.target.value } }); say('Role updated.'); load(); } catch (x) { say(x.message, true); } }}><option value="admin">Admin</option><option value="staff">Staff</option></select>
              : <Badge kind={r.role === 'owner' ? 'rust' : 'gray'}>{r.role[0].toUpperCase() + r.role.slice(1)}</Badge>) },
            { key: 'last', label: 'Last sign-in', w: '20%', render: (r) => (r.last_login ? ago(r.last_login) : 'Never') },
            { key: 'a', label: '', w: '32%', render: (r) => (owner && r.role !== 'owner' ? (
              <span className="acts">
                <button type="button" className="linkbtn" onClick={() => setReset(r)}>Reset password</button>
                <button type="button" className="linkbtn muted-link" onClick={async () => { if (!confirm(`Remove ${r.name}? They won't be able to sign in.`)) return; try { await api(`/api/team/${r.id}`, { method: 'DELETE', body: {} }); say('Removed.'); load(); } catch (x) { say(x.message, true); } }}>Remove</button>
              </span>) : null) },
          ]} />
      </Card>
      <Card title="What each role can do">
        <ul className="plain">
          <li><strong>Owner:</strong> everything, plus adding people, roles and password resets.</li>
          <li><strong>Admin:</strong> everything except managing the team. Can change settings and deal terms.</li>
          <li><strong>Staff:</strong> listings, buyers, sellers, deals and money. Can't change settings.</li>
        </ul>
      </Card>
      {adding && (
        <Modal title="Add a team member" onClose={() => setAdding(false)}>
          <RecordForm fields={[
            { k: 'name', label: 'Name', req: true }, { k: 'email', label: 'Email', type: 'email', req: true },
            { k: 'role', label: 'Role', type: 'select', options: [{ value: 'staff', label: 'Staff' }, { value: 'admin', label: 'Admin' }], blank: false, default: 'staff' },
            { k: 'password', label: 'Starting password', type: 'password', req: true, hint: 'At least 10 characters. Give it to them in person or by phone; they can change it in My account.' },
          ]} onCancel={() => setAdding(false)} submitLabel="Add person"
            onSubmit={async (v) => { await api('/api/team', { method: 'POST', body: v }); say(`${v.name} can sign in now.`); setAdding(false); load(); }} />
        </Modal>
      )}
      {reset && (
        <Modal title={`Reset password for ${reset.name}`} onClose={() => setReset(null)}>
          <RecordForm fields={[{ k: 'password', label: 'New password', type: 'password', req: true, hint: 'At least 10 characters.' }]} onCancel={() => setReset(null)} submitLabel="Set password"
            onSubmit={async (v) => { await api(`/api/team/${reset.id}`, { method: 'PATCH', body: { password: v.password } }); say('Password reset.'); setReset(null); }} />
        </Modal>
      )}
    </>
  );
}

function Me({ user, onSignOut }) {
  const { say } = useAdmin();
  const [key, setKey] = useState(0);
  return (
    <div className="row">
      <Card className="grow" title="Change your password">
        <RecordForm key={key} fields={[
          { k: 'current', label: 'Current password', type: 'password', req: true },
          { k: 'password', label: 'New password', type: 'password', req: true, hint: 'At least 10 characters.' },
        ]} submitLabel="Change password"
          onSubmit={async (v) => { await api('/api/auth', { method: 'POST', body: { action: 'password', ...v } }); say('Password changed.'); setKey((k) => k + 1); }} />
      </Card>
      <Card className="narrow" title="Signed in as">
        <p><strong>{user.name}</strong><br /><span className="muted">{user.email}</span></p>
        <Btn kind="ghost" onClick={onSignOut}>Sign out</Btn>
      </Card>
    </div>
  );
}
