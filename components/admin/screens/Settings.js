'use client';
import { useEffect, useState } from 'react';
import { useAdmin, api, byId } from '../store';
import { morningMessage } from '@/lib/morning-message';
import { PageHead, Tabs, Card, Table, TwoLine, Badge, Btn, Empty, Modal, RecordForm, Chips, ago, copyText, today, ask } from '../ui';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function Settings({ onSignOut }) {
  const { user } = useAdmin();
  const initial = typeof window !== 'undefined' ? new URLSearchParams(location.search).get('tab') : null;
  const [tab, setTab] = useState(['morning', 'terms', 'team', 'me'].includes(initial) ? initial : 'morning');
  return (
    <>
      <PageHead title="Settings" sub="Morning text, deal terms, and logins." />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'morning', label: 'Morning text' }, { id: 'terms', label: 'Deal terms' }, { id: 'team', label: 'Team & logins' }, { id: 'me', label: 'My account' }]} />
      {user.role === 'staff' && tab !== 'me' && <p className="note">You can see these, but only Clay or an admin can change them.</p>}
      {tab === 'morning' && <Morning />}
      {tab === 'terms' && <Terms />}
      {tab === 'team' && <Team />}
      {tab === 'me' && <Me user={user} onSignOut={onSignOut} />}
    </>
  );
}

// Built in lib/morning-message.js so the server sends exactly what this page previews.
export { morningMessage } from '@/lib/morning-message';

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
      <div className="narrow stack">
      <Texting canEdit={canEdit} owner={user.role === 'owner'} />
      <Card title="Today's message">
        <div className="sms">{msg}</div>
        <div className="btn-row">
          <Btn onClick={async () => { const ok = await copyText(msg); say(ok ? 'Copied.' : 'Could not copy.', !ok); }}>Copy message</Btn>
          {cfg.phone && <a className="btn btn-ghost" href={`sms:${String(cfg.phone).replace(/[^\d+]/g, '')}?&body=${encodeURIComponent(msg)}`}>Open in Messages</a>}
        </div>
      </Card>
      </div>
    </div>
  );
}

// Texting through Twilio, plus the schedule key GitHub uses to trigger the daily send.
function Texting({ canEdit, owner }) {
  const { say } = useAdmin();
  const [st, setSt] = useState(null);
  const [form, setForm] = useState({ sid: '', token: '', from: '' });
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState('');
  async function load() { try { setSt(await api('/api/morning')); } catch (e) { setSt({ error: e.message }); } }
  useEffect(() => { if (canEdit) load(); }, [canEdit]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!canEdit) return null;
  const act = async (action, extra = {}, done = '') => {
    setBusy(action);
    try { const r = await api('/api/morning', { method: 'POST', body: { action, ...extra } }); if (done) say(done); await load(); return r; }
    catch (e) { say(e.message, true); return null; }
    finally { setBusy(''); }
  };
  const t = st?.twilio;
  const last = st?.last;
  return (
    <Card title="Sending" right={t ? <Badge kind={t.connected ? 'green' : 'gray'}>{t.connected ? 'Texting on' : 'Not connected'}</Badge> : null}>
      {!st ? <p className="muted small">Checking…</p> : st.error ? <p className="muted small">{st.error}</p> : t.connected ? (
        <>
          <p className="small">Texts come from <strong>{t.from}</strong> (Twilio account {t.account}).</p>
          {last && <p className="muted small">Last text: {new Date(last.at).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })}{last.ok ? (last.test ? ' (test)' : '') : ` · didn't send: ${last.error}`}</p>}
          <div className="btn-row">
            <Btn small onClick={() => act('test', {}, 'Sent. Check the phone.')} disabled={!!busy}>{busy === 'test' ? 'Sending…' : 'Send it now'}</Btn>
            {owner && <Btn small kind="ghost" onClick={async () => { if ((await ask('Disconnect Twilio? The morning text will stop sending.'))) act('disconnect', {}, 'Twilio disconnected.'); }} disabled={!!busy}>Disconnect</Btn>}
          </div>
          <hr className="sep" />
          <p className="small"><strong>Daily schedule.</strong> {st.keyMade ? `Schedule key made ${new Date(st.keyMade).toLocaleDateString()}.` : 'Not set up yet.'}</p>
          {owner && !key && <Btn small kind="ghost" onClick={async () => { if (st.keyMade && !(await ask('Make a new key? The old one stops working.'))) return; const r = await act('key'); if (r?.key) setKey(r.key); }} disabled={!!busy}>{st.keyMade ? 'Make a new schedule key' : 'Make the schedule key'}</Btn>}
          {key && (
            <div className="keybox">
              <p className="small">Copy this now. It won't be shown again.</p>
              <code>{key}</code>
              <Btn small onClick={async () => { const ok = await copyText(key); say(ok ? 'Key copied.' : 'Could not copy.', !ok); }}>Copy key</Btn>
              <p className="muted small">In GitHub, open the site's repo › Settings › Secrets and variables › Actions › New repository secret. Name it <strong>MORNING_KEY</strong> and paste the key. The text then goes out on its own at the time set here.</p>
            </div>
          )}
        </>
      ) : owner ? (
        <form className="form" data-champion-form="off" onSubmit={(e) => { e.preventDefault(); act('connect', form, 'Twilio connected.').then((r) => r && setForm({ sid: '', token: '', from: '' })); }}>
          <p className="muted small">Sending real texts needs a <a href="https://www.twilio.com/try-twilio" target="_blank" rel="noopener noreferrer">Twilio account</a> (about $1 a month for the number plus about a cent a text). From the Twilio Console, copy the three items below.</p>
          <label className="field"><span className="field-l">Account SID</span><input value={form.sid} onChange={(e) => setForm({ ...form, sid: e.target.value })} placeholder="AC…" autoComplete="off" spellCheck="false" /></label>
          <label className="field"><span className="field-l">Auth Token</span><input type="password" value={form.token} onChange={(e) => setForm({ ...form, token: e.target.value })} autoComplete="new-password" /></label>
          <label className="field"><span className="field-l">Twilio phone number</span><input value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value })} placeholder="(979) 555-0123" /></label>
          <p className="muted small">The token is stored on the site's server and never shown again, even here.</p>
          <Btn type="submit" small disabled={!!busy}>{busy === 'connect' ? 'Connecting…' : 'Connect Twilio'}</Btn>
        </form>
      ) : <p className="muted small">Texting isn't connected. The owner can connect a Twilio account here. Until then, copy today's message below and text it to Clay.</p>}
    </Card>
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
        <p className="muted">Write these once so nobody has to remember them on the phone.</p>
        <div className="form-grid">
          <label className="field half"><span className="field-l">Clay's usual commission, per head ($)</span><input inputMode="decimal" value={t.commission_per_head || ''} placeholder="e.g. 25" disabled={!canEdit} onChange={(e) => setT({ ...t, commission_per_head: e.target.value, commission_pct: e.target.value ? '' : t.commission_pct })} /></label>
          <label className="field half"><span className="field-l">…or % of the sale</span><input inputMode="decimal" value={t.commission_pct || ''} placeholder="e.g. 3" disabled={!canEdit} onChange={(e) => setT({ ...t, commission_pct: e.target.value, commission_per_head: e.target.value ? '' : t.commission_per_head })} /><small>Fills in on every sale, so seller payouts come out right.</small></label>
        </div>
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
  const [invites, setInvites] = useState([]);
  const [inviting, setInviting] = useState(false);
  const [sent, setSent] = useState(null);
  const [reset, setReset] = useState(null);
  const owner = user.role === 'owner';
  const canInvite = owner || user.role === 'admin';
  async function load() {
    try { const r = await api('/api/team'); setRows(r.rows); } catch (e) { say(e.message, true); }
    if (canInvite) try { const r = await api('/api/invites'); setInvites(r.rows); } catch { /* ignore */ }
  }
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <div className="bar-row"><p className="muted">Each person signs in with their own email and password. {canInvite ? 'Invite someone and they set up their own login.' : 'Ask the owner or an admin to invite people.'}</p>{canInvite && <Btn onClick={() => setInviting(true)}>+ Invite someone</Btn>}</div>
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
                <button type="button" className="linkbtn muted-link" onClick={async () => { if (!(await ask(`Remove ${r.name}? They won't be able to sign in.`))) return; try { await api(`/api/team/${r.id}`, { method: 'DELETE', body: {} }); say('Removed.'); load(); } catch (x) { say(x.message, true); } }}>Remove</button>
              </span>) : null) },
          ]} />
      </Card>
      {canInvite && invites.length > 0 && (
        <Card title="Waiting to join" pad={false}>
          <Table minWidth={560} rows={invites}
            cols={[
              { key: 'email', label: 'Invited', w: '40%', render: (r) => <TwoLine main={r.name || r.email} sub={r.name ? r.email : null} /> },
              { key: 'role', label: 'Role', w: '15%', render: (r) => <Badge kind="gray">{r.role === 'admin' ? 'Admin' : 'Staff'}</Badge> },
              { key: 'by', label: 'Sent', w: '25%', render: (r) => <TwoLine main={ago(r.created_at)} sub={`${r.invited_by_name ? `by ${r.invited_by_name} · ` : ''}link works until ${new Date(r.expires_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`} /> },
              { key: 'a', label: '', w: '20%', render: (r) => (
                <span className="acts">
                  <button type="button" className="linkbtn" onClick={() => setInviting({ email: r.email, name: r.name || '', role: r.role })}>New link</button>
                  <button type="button" className="linkbtn muted-link" onClick={async () => { if (!(await ask({ title: `Cancel the invite for ${r.name || r.email}?`, body: 'Their link stops working.', ok: 'Cancel invite', danger: true }))) return; try { await api('/api/invites', { method: 'POST', body: { t: 'cancel', id: r.id } }); say('Invite canceled.'); load(); } catch (x) { say(x.message, true); } }}>Cancel</button>
                </span>) },
            ]} />
        </Card>
      )}
      <Card title="What each role can do">
        <ul className="plain">
          <li><strong>Owner:</strong> everything, plus roles, password resets and removing people.</li>
          <li><strong>Admin:</strong> everything except roles, password resets and removing people. Can invite admins and staff, and change settings and deal terms.</li>
          <li><strong>Staff:</strong> listings, buyers, sellers, deals and money. Can't change settings or invite people.</li>
        </ul>
      </Card>
      {inviting && (
        <Modal title="Invite someone" onClose={() => setInviting(false)}>
          <RecordForm initial={typeof inviting === 'object' ? inviting : { role: 'admin' }} fields={[
            { k: 'email', label: 'Their email', type: 'email', req: true, hint: 'They’ll sign in with this email.' },
            { k: 'name', label: 'Their name', hint: 'Optional. They can change it.' },
            { k: 'role', label: 'Role', type: 'seg', options: [{ value: 'admin', label: 'Admin' }, { value: 'staff', label: 'Staff' }], default: 'admin' },
          ]} onCancel={() => setInviting(false)} submitLabel="Create invite link"
            onSubmit={async (v) => { const r = await api('/api/invites', { method: 'POST', body: v }); setInviting(false); setSent({ ...r.row, link: `${window.location.origin}${r.path}` }); load(); }} />
        </Modal>
      )}
      {sent && <InviteSent invite={sent} from={user.name} onClose={() => setSent(null)} />}
      {reset && (
        <Modal title={`Reset password for ${reset.name}`} onClose={() => setReset(null)}>
          <RecordForm fields={[{ k: 'password', label: 'New password', type: 'password', req: true, hint: 'At least 10 characters.' }]} onCancel={() => setReset(null)} submitLabel="Set password"
            onSubmit={async (v) => { await api(`/api/team/${reset.id}`, { method: 'PATCH', body: { password: v.password } }); say('Password reset.'); setReset(null); }} />
        </Modal>
      )}
    </>
  );
}

// The link, shown once, with easy ways to send it.
function InviteSent({ invite, from, onClose }) {
  const { say } = useAdmin();
  const who = invite.name ? invite.name.split(' ')[0] : '';
  const role = invite.role === 'admin' ? 'an admin' : 'a team member';
  const msg = `${who ? `Hi ${who}, ` : ''}${from ? `${from.split(' ')[0]} here. ` : ''}I've added you to the CowPimpin' manager as ${role}. Tap this link to set up your login (it works for 7 days): ${invite.link}`;
  const mail = `mailto:${encodeURIComponent(invite.email)}?subject=${encodeURIComponent("You're invited to the CowPimpin' manager")}&body=${encodeURIComponent(msg)}`;
  const sms = `sms:?&body=${encodeURIComponent(msg)}`;
  return (
    <Modal title="Invite ready" onClose={onClose}>
      <p>Send this link to <strong>{invite.name || invite.email}</strong>. It works once, for 7 days.</p>
      <div className="inv-link"><code>{invite.link}</code></div>
      <div className="inv-acts">
        <Btn onClick={async () => { await copyText(invite.link); say('Link copied.'); }}>Copy link</Btn>
        <a className="btn btn-ghost" href={mail}>Email it</a>
        <a className="btn btn-ghost" href={sms}>Text it</a>
      </div>
      <p className="muted small">For safety the link is only shown now. If it gets lost, make a new one from “Waiting to join.”</p>
      <div className="form-actions"><span className="spacer" /><Btn kind="ghost" onClick={onClose}>Done</Btn></div>
    </Modal>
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
      {user.role === 'owner' && <StartFresh />}
    </div>
  );
}

// Owner only: erase every record and start clean. Logins and settings stay.
function StartFresh() {
  const { say } = useAdmin();
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    try { await api('/api/reset', { method: 'POST', body: { confirm: word } }); location.assign('/admin'); }
    catch (e) { setBusy(false); say(e.message, true); }
  }
  return (
    <Card className="grow" title="Start fresh">
      <p className="muted">Erase every buyer, seller, lead, listing, sale, payment and cost. Team logins and settings stay. Listings come back from HerdYard on their own.</p>
      {!open ? <Btn kind="danger" onClick={() => setOpen(true)}>Erase everything…</Btn> : (
        <div className="form">
          <label className="field"><span className="field-l">This can’t be undone. Type ERASE to confirm.</span><input value={word} onChange={(e) => setWord(e.target.value)} autoFocus autoComplete="off" /></label>
          <div className="form-actions"><Btn kind="ghost" onClick={() => { setOpen(false); setWord(''); }}>Cancel</Btn><span className="spacer" />
            <Btn kind="danger" disabled={busy || word.trim().toUpperCase() !== 'ERASE'} onClick={go}>{busy ? 'Erasing…' : 'Erase everything'}</Btn></div>
        </div>
      )}
    </Card>
  );
}
