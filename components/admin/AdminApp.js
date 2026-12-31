'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Ctx, api, TABLE_NAMES } from './store';
import { Btn, Toast, ask, AskHost } from './ui';
import Dashboard from './screens/Dashboard';
import Listings from './screens/Listings';
import Buyers from './screens/Buyers';
import BuyerProfile from './screens/BuyerProfile';
import Sellers from './screens/Sellers';
import Pipeline from './screens/Pipeline';
import Money from './screens/Money';
import Stats from './screens/Stats';
import Live from './screens/Live';
import Referrals from './screens/Referrals';
import Tools from './screens/Tools';
import Settings from './screens/Settings';

const ICON = {
  dashboard: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  pipeline: 'M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v6h-4z',
  listings: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01',
  leads: 'M22 12h-6l-2 3h-4l-2-3H2M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z',
  buyers: 'M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6',
  sellers: 'M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8zM7.5 7.5h.01',
  deals: 'M3 7h18v13H3zM8 7V4h8v3M3 12h18',
  money: 'M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6',
  stats: 'M3 3v18h18M7 15l4-4 3 3 5-6',
  live: 'M23 7l-7 5 7 5V7zM1 5h15v14H1z',
  referrals: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M19 8v6M22 11h-6',
  tools: 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1',
};
const Icon = ({ d }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);

export default function AdminApp() {
  const [auth, setAuth] = useState({ state: 'loading' });
  const check = useCallback(async () => {
    try {
      const r = await api('/api/auth');
      setAuth(r.needsSetup ? { state: 'setup' } : r.user ? { state: 'in', user: r.user } : { state: 'login' });
    } catch (e) {
      setAuth({ state: 'down', error: e.message });
    }
  }, []);
  const [joining, setJoining] = useState(false);
  useEffect(() => { setJoining(window.location.pathname.startsWith('/admin/join')); check(); }, [check]);

  // Someone opening an invite link sets up their login first.
  if (joining) return <Join onDone={(user) => { window.history.replaceState(null, '', '/admin'); setJoining(false); setAuth({ state: 'in', user }); }} />;
  if (auth.state === 'loading') return <div className="gate"><p className="muted">Loading…</p></div>;
  if (auth.state === 'down') return <DbDown msg={auth.error} retry={check} />;
  if (auth.state === 'setup' || auth.state === 'login') return <Gate mode={auth.state} onDone={(user) => setAuth({ state: 'in', user })} />;
  return <Shell user={auth.user} onSignOut={() => setAuth({ state: 'login' })} />;
}

function DbDown({ msg, retry }) {
  return (
    <div className="gate">
      <div className="gate-card">
        <Brand dark />
        <h1>The database isn't available</h1>
        <p className="muted">{msg || 'The admin can’t reach its database right now.'} The public website still works. Try again in a minute.</p>
        <Btn onClick={retry}>Try again</Btn>
      </div>
    </div>
  );
}

function Brand({ dark }) {
  return (
    <div className={`brand ${dark ? 'brand-dark' : ''}`}>
      <span className="brand-mark"><img src="/img/mark-light.png" alt="" width="30" height="16" /></span>
      <span className="brand-txt"><span className="brand-name">COWPIMPIN'</span><span className="brand-sub">Admin</span></span>
    </div>
  );
}

function Gate({ mode, onDone }) {
  const setup = mode === 'setup';
  const [v, setV] = useState({ name: '', email: '', password: '', password2: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setV((p) => ({ ...p, [k]: e.target.value }));
  async function submit(e) {
    e.preventDefault();
    setErr('');
    if (setup && v.password !== v.password2) { setErr("The passwords don't match."); return; }
    setBusy(true);
    try {
      const r = await api('/api/auth', { method: 'POST', body: { action: setup ? 'setup' : 'login', ...v } });
      onDone(r.user);
    } catch (x) { setErr(x.message); setBusy(false); }
  }
  return (
    <div className="gate">
      <form className="gate-card form" onSubmit={submit} data-champion-form="off" noValidate>
        <Brand dark />
        <h1>{setup ? 'Set up the owner account' : 'Sign in'}</h1>
        <p className="muted">{setup ? 'This is the first sign-in. The owner can add Dawn, Laura, Stella, Kayla and the rest of the team in Settings.' : 'CowPimpin’ team admin.'}</p>
        {setup && <label className="field"><span className="field-l">Your name</span><input value={v.name} onChange={set('name')} autoComplete="name" required /></label>}
        <label className="field"><span className="field-l">Email</span><input type="email" value={v.email} onChange={set('email')} autoComplete="username" required /></label>
        <label className="field"><span className="field-l">Password</span><input type="password" value={v.password} onChange={set('password')} autoComplete={setup ? 'new-password' : 'current-password'} required />{setup && <small>At least 10 characters.</small>}</label>
        {setup && <label className="field"><span className="field-l">Password again</span><input type="password" value={v.password2} onChange={set('password2')} autoComplete="new-password" required /></label>}
        {err && <p className="form-err" role="alert">{err}</p>}
        <button className="btn btn-primary btn-full" type="submit" disabled={busy}>{busy ? 'One moment…' : setup ? 'Create owner account' : 'Sign in'}</button>
        {!setup && <p className="muted small">Forgot your password? Ask the owner to reset it in Settings › Team. New here? Ask an admin for an invite link.</p>}
      </form>
    </div>
  );
}

function Join({ onDone }) {
  const [code] = useState(() => (typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('code') || '' : ''));
  const [inv, setInv] = useState(null);
  const [bad, setBad] = useState('');
  const [v, setV] = useState({ name: '', password: '', password2: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api(`/api/invite?code=${encodeURIComponent(code)}`).then((r) => { setInv(r.invite); setV((p) => ({ ...p, name: r.invite.name || '' })); }).catch((e) => setBad(e.message));
  }, [code]);
  const set = (k) => (e) => setV((p) => ({ ...p, [k]: e.target.value }));
  async function submit(e) {
    e.preventDefault(); setErr('');
    if (v.password !== v.password2) { setErr("The passwords don't match."); return; }
    setBusy(true);
    try { const r = await api('/api/invite', { method: 'POST', body: { code, ...v } }); onDone(r.user); }
    catch (x) { setErr(x.message); setBusy(false); }
  }
  if (bad) return (
    <div className="gate"><div className="gate-card form"><Brand dark /><h1>Invite link not working</h1><p className="muted">{bad}</p>
      <a className="btn btn-primary btn-full" href="/admin">Go to sign in</a></div></div>
  );
  if (!inv) return <div className="gate"><p className="muted">Loading…</p></div>;
  const role = inv.role === 'admin' ? 'an admin' : 'a team member';
  return (
    <div className="gate">
      <form className="gate-card form" onSubmit={submit} data-champion-form="off" noValidate>
        <Brand dark />
        <h1>Join the CowPimpin’ team</h1>
        <p className="muted">{inv.invited_by ? `${inv.invited_by} invited you` : 'You’re invited'} to the CowPimpin’ manager as {role}. Set up your login below.</p>
        <label className="field"><span className="field-l">Email</span><input type="email" value={inv.email} readOnly autoComplete="username" /><small>You’ll sign in with this email.</small></label>
        <label className="field"><span className="field-l">Your name</span><input value={v.name} onChange={set('name')} autoComplete="name" required /></label>
        <label className="field"><span className="field-l">Choose a password</span><input type="password" value={v.password} onChange={set('password')} autoComplete="new-password" required /><small>At least 10 characters.</small></label>
        <label className="field"><span className="field-l">Password again</span><input type="password" value={v.password2} onChange={set('password2')} autoComplete="new-password" required /></label>
        {err && <p className="form-err" role="alert">{err}</p>}
        <button className="btn btn-primary btn-full" type="submit" disabled={busy}>{busy ? 'One moment…' : 'Create my login'}</button>
      </form>
    </div>
  );
}

const NAV = [
  { group: 'Work', items: [{ id: 'dashboard', label: 'Dashboard', href: '/admin' }, { id: 'pipeline', label: 'Pipeline' }, { id: 'listings', label: 'Listings' }, { id: 'live', label: 'Clay Live' }] },
  { group: 'People', items: [{ id: 'buyers', label: 'Buyers' }, { id: 'sellers', label: 'Sellers' }] },
  { group: 'Business', items: [{ id: 'referrals', label: 'Referrals' }, { id: 'money', label: 'Money' }, { id: 'stats', label: 'Site stats' }] },
  { group: 'Admin', items: [{ id: 'tools', label: 'Tools' }, { id: 'settings', label: 'Settings' }] },
];

function Shell({ user, onSignOut }) {
  // The team's own visits to the website don't count in Stats.
  useEffect(() => { try { localStorage.setItem('cp-no-track', '1'); } catch {} }, []);
  const path = usePathname();
  const router = useRouter();
  const parts = path.replace(/^\/admin\/?/, '').split('/').filter(Boolean);
  const section = parts[0] || 'dashboard';
  const subId = parts[1] ? parseInt(parts[1], 10) : null;

  const [data, setData] = useState(() => Object.fromEntries(TABLE_NAMES.map((t) => [t, []])));
  const [settings, setSettings] = useState({});
  const [loaded, setLoaded] = useState(false);
  const [loadErr, setLoadErr] = useState('');
  const [toast, setToast] = useState(null);
  const [menu, setMenu] = useState(false);
  const [hy, setHy] = useState({ busy: false });
  const [demo, setDemo] = useState({ on: false, busy: false });

  const say = useCallback((text, bad = false) => {
    setToast({ text, bad });
    clearTimeout(globalThis.__cpToast);
    globalThis.__cpToast = setTimeout(() => setToast(null), 3200);
  }, []);

  const reload = useCallback(async (table) => {
    const r = await api(`/api/data/${table}`);
    setData((p) => ({ ...p, [table]: r.rows }));
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const results = await Promise.all(TABLE_NAMES.map((t) => api(`/api/data/${t}`)));
      setData(Object.fromEntries(TABLE_NAMES.map((t, i) => [t, results[i].rows])));
      const s = await api('/api/settings');
      setSettings(s.settings);
      api('/api/demo').then((d) => setDemo((p) => ({ ...p, on: Boolean(d.on) }))).catch(() => {});
      setLoaded(true);
      setLoadErr('');
    } catch (e) {
      if (e.status === 401) onSignOut(); else setLoadErr(e.message);
    }
  }, [onSignOut]);
  useEffect(() => { loadAll(); }, [loadAll]);

  // Pull Clay's listings from HerdYard: quietly when the admin opens, or right away from the button.
  const syncHy = useCallback(async (force = false) => {
    setHy((p) => ({ ...p, busy: true }));
    try {
      const r = await api('/api/herdyard/sync', { method: 'POST', body: { force } });
      setHy({ busy: false, last: r.last, total: r.total, error: '' });
      if (!r.skipped) { await reload('listings'); if (r.calls) await reload('tasks'); }
      await reload('pipeline').catch(() => {});
      const callsMsg = r.calls ? ` ${r.calls} matching buyer${r.calls === 1 ? '' : 's'} added to the call list.` : '';
      if (!r.skipped && r.added) say(`${r.added} new listing${r.added === 1 ? '' : 's'} from HerdYard.${callsMsg}`);
      else if (force) say('Synced with HerdYard. Everything is up to date.');
    } catch (e) {
      if (e.status === 401) { onSignOut(); return; }
      setHy((p) => ({ ...p, busy: false, error: e.message }));
      if (force) say(e.message, true);
    }
  }, [reload, say, onSignOut]);
  // On open: pull HerdYard listings, then run the once-a-day call list check.
  useEffect(() => {
    (async () => {
      await syncHy(false);
      try { const r = await api('/api/daily', { method: 'POST', body: {} }); if (r.added) { await reload('tasks'); await reload('buyers'); await reload('listings'); } } catch {}
    })();
  }, [syncHy, reload]);

  const value = useMemo(() => {
    const handle = (e) => { if (e.status === 401) onSignOut(); throw e; };
    // The server updates a buyer's "last talked to" on calls, notes, sends and deals; pick that up.
    const touched = (table, row) => {
      if (row?.buyer_id && ['tasks', 'buyer_notes', 'sends', 'deals', 'leads'].includes(table)) { reload('buyers').catch(() => {}); if (table === 'deals') reload('leads').catch(() => {}); }
      if (table === 'leads' && (row?.buyer_id || row?.seller_id)) reload('referrals').catch(() => {});
      // Deals and referral payouts update each other on the server.
      if (table === 'deals') { reload('referrals').catch(() => {}); reload('referrers').catch(() => {}); }
      if (table === 'referrals') reload('deals').catch(() => {});
      // The server gives every seller lead and listing a pipeline card.
      if (['leads', 'listings', 'pipeline'].includes(table)) reload('pipeline').catch(() => {});
    };
    const upsertLocal = (table, row) => setData((p) => {
      const list = p[table] || [];
      const i = list.findIndex((x) => x.id === row.id);
      return { ...p, [table]: i >= 0 ? list.map((x) => (x.id === row.id ? row : x)) : [row, ...list] };
    });
    return {
      user, data, settings, say, reload, loadAll, hy, syncHy,
      go: (href) => { setMenu(false); router.push(href); },
      create: async (table, obj) => { try { const r = await api(`/api/data/${table}`, { method: 'POST', body: obj }); upsertLocal(table, r.row); touched(table, r.row); return r.row; } catch (e) { return handle(e); } },
      update: async (table, id, obj) => { try { const r = await api(`/api/data/${table}/${id}`, { method: 'PATCH', body: obj }); upsertLocal(table, r.row); touched(table, r.row); return r.row; } catch (e) { return handle(e); } },
      remove: async (table, id) => { try { await api(`/api/data/${table}/${id}`, { method: 'DELETE', body: {} }); setData((p) => ({ ...p, [table]: p[table].filter((x) => x.id !== id) }));
        // Records tied to a removed person were cleared or detached on the server; refresh them.
        const linked = { buyers: ['deals', 'leads', 'referrals', 'tasks', 'sends', 'listings', 'buyer_notes'], sellers: ['listings', 'purchases', 'leads', 'referrals', 'pipeline'], referrers: ['referrals'], leads: ['pipeline', 'referrals'] }[table] || [];
        linked.forEach((t) => reload(t).catch(() => {}));
      } catch (e) { return handle(e); } },
      saveSetting: async (key, val) => { await api('/api/settings', { method: 'PUT', body: { key, value: val } }); setSettings((p) => ({ ...p, [key]: val })); },
    };
  }, [user, data, settings, say, reload, loadAll, hy, syncHy, router, onSignOut]);

  const counts = {
    listings: data.listings.filter((l) => l.status !== 'Sold').length || '', // what's for sale
    pipeline: data.leads.filter((l) => l.status === 'New').length || '',
    buyers: data.tasks.filter((t) => !t.done).length || '',
    referrals: data.referrals.filter((r) => r.status === 'To pay').length || '',
  };
  const badge = { listings: counts.listings, pipeline: counts.pipeline ? `${counts.pipeline} new` : '', buyers: counts.buyers ? `${counts.buyers} to call` : '', referrals: counts.referrals ? `${counts.referrals} to pay` : '' };

  // Example data: adds made-up records (all marked as examples) or removes exactly those.
  const toggleDemo = async () => {
    const turnOn = !demo.on;
    const ok = await ask(turnOn
      ? { title: 'Add example data?', body: "Fills the manager with made-up listings, buyers, referrers and deals so you can see how it all works. Turn it off anytime to remove it.", ok: 'Add example data', cancel: 'Not now' }
      : { title: 'Remove example data?', body: 'Every example record goes. Your real records stay.', ok: 'Remove it', cancel: 'Keep it', danger: true });
    if (!ok) return;
    setDemo((p) => ({ ...p, busy: true }));
    try {
      const d = await api('/api/demo', { method: 'POST', body: { on: turnOn } });
      setDemo({ on: Boolean(d.on), busy: false });
      await loadAll();
      say(turnOn ? 'Example data added. Look around: Pipeline, Buyers, Referrals, Money.' : 'Example data removed.');
    } catch (e) { setDemo((p) => ({ ...p, busy: false })); say(e.message, true); }
  };

  async function signOut() {
    await api('/api/auth', { method: 'POST', body: { action: 'logout' } }).catch(() => {});
    onSignOut();
  }

  let screen;
  if (!loaded) screen = loadErr ? <div className="card pad"><h2>Couldn't load the admin</h2><p className="muted">{loadErr}</p><Btn onClick={loadAll}>Try again</Btn></div> : <p className="muted">Loading…</p>;
  else if (section === 'listings') screen = <Listings />;
  else if (section === 'buyers' && subId) screen = <BuyerProfile id={subId} />;
  else if (section === 'buyers') screen = <Buyers />;
  else if (section === 'sellers') screen = <Sellers />;
  else if (section === 'leads') screen = <Pipeline initialTab="buyers" />; // the old Leads page
  else if (section === 'pipeline') screen = <Pipeline />;
  else if (section === 'deals') screen = <Money />; // Deals folded into Money and Pipeline → Trucking
  else if (section === 'referrals') screen = <Referrals />;
  else if (section === 'money') screen = <Money />;
  else if (section === 'stats') screen = <Stats />;
  else if (section === 'live') screen = <Live />;
  else if (section === 'tools') screen = <Tools />;
  else if (section === 'settings') screen = <Settings onSignOut={signOut} />;
  else screen = <Dashboard />;

  return (
    <Ctx.Provider value={value}>
      <div className="app">
        <aside className={`side${menu ? ' open' : ''}`}>
          <div className="side-top">
            <Brand />
            <button type="button" className="menu-btn" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>{menu ? 'Close' : 'Menu'}</button>
          </div>
          <a className="to-site" href="/"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6" /></svg>Back to website</a>
          <nav className="nav" aria-label="Admin">
            {NAV.map((g) => (
              <div key={g.group} className="nav-group">
                <span className="nav-label">{g.group}</span>
                {g.items.map((it) => (
                  <Link key={it.id} href={it.href || `/admin/${it.id}`} className={`nav-link${(section === 'leads' ? 'pipeline' : section) === it.id ? ' on' : ''}`} aria-current={(section === 'leads' ? 'pipeline' : section) === it.id ? 'page' : undefined} onClick={() => setMenu(false)}>
                    <Icon d={ICON[it.id]} />
                    <span>{it.label}</span>
                    {badge[it.id] ? <span className={`nav-badge${it.id !== 'listings' ? ' hot' : ''}`}>{badge[it.id]}</span> : null}
                  </Link>
                ))}
              </div>
            ))}
          </nav>
          <div className="demo-row">
            <span className="demo-txt"><span className="demo-l">Example data</span><span className="demo-s">{demo.busy ? (demo.on ? 'Removing…' : 'Adding…') : demo.on ? 'On: made-up records' : 'See how it all works'}</span></span>
            {['owner', 'admin'].includes(user.role) ? (
              <button type="button" role="switch" aria-checked={demo.on} aria-label="Example data" disabled={demo.busy} className={`switch${demo.on ? ' on' : ''}`} onClick={toggleDemo}><span /></button>
            ) : <span className="demo-s">{demo.on ? 'On' : 'Off'}</span>}
          </div>
          <div className="me">
            <span className="avatar">{user.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()}</span>
            <span className="me-txt"><span className="me-name">{user.name}</span><span className="me-role">{user.role[0].toUpperCase() + user.role.slice(1)}</span></span>
            <button type="button" className="signout" onClick={signOut}>Sign out</button>
          </div>
        </aside>
        <main className="main">
          {demo.on && (
            <div className="demo-banner" role="status">
              <strong>Example data is on.</strong><span className="demo-more"> Made-up records to show how the manager works. Real records are still here.</span>
              {['owner', 'admin'].includes(user.role) && <button type="button" className="linkbtn" disabled={demo.busy} onClick={toggleDemo}>Turn it off</button>}
            </div>
          )}
          {screen}
        </main>
        {/* Phones: app-style tabs at the bottom. "More" opens the full menu. */}
        <nav className="tabbar" aria-label="Main">
          {[['dashboard', 'Home', '/admin'], ['pipeline', 'Pipeline'], ['buyers', 'Buyers'], ['money', 'Money']].map(([id, label, href]) => {
            const on = (section === 'leads' ? 'pipeline' : section) === id && !menu;
            return (
              <Link key={id} href={href || `/admin/${id}`} className={`tb${on ? ' on' : ''}`} aria-current={on ? 'page' : undefined} onClick={() => setMenu(false)}>
                <span className="tb-ic"><Icon d={ICON[id]} />{badge[id] ? <span className="tb-dot" aria-label={String(badge[id])} /> : null}</span>
                <span>{label}</span>
              </Link>
            );
          })}
          <button type="button" className={`tb${menu || !['dashboard', 'pipeline', 'buyers', 'money', 'leads'].includes(section) ? ' on' : ''}`} aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
            <span className="tb-ic"><Icon d="M4 6h16M4 12h16M4 18h16" /></span>
            <span>More</span>
          </button>
        </nav>
      </div>
      <Toast msg={toast} />
      <AskHost />
    </Ctx.Provider>
  );
}
