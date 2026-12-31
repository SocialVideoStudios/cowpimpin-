'use client';
import { useEffect, useState } from 'react';
import { api, useAdmin } from '../store';
import { PageHead, Card, Btn, ask } from '../ui';

// Clay Live: go on and off the air, set the YouTube channel, and keep an eye on the chat.
const EMOJI = { heart: '❤️', like: '👍', fire: '🔥', laugh: '😂', clap: '👏', cow: '🐄' };
function ago(at) {
  const s = Math.max(0, (Date.now() - new Date(at).getTime()) / 1000);
  if (s < 45) return 'now'; if (s < 3600) return `${Math.round(s / 60)}m`; if (s < 86400) return `${Math.round(s / 3600)}h`;
  return new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export default function Live() {
  const { say, user } = useAdmin();
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [line, setLine] = useState('');
  const load = () => api('/api/live').then((r) => { setD(r); setErr(''); setForm((f) => f || { source: r.settings.source, title: r.settings.title, next: r.settings.next }); }).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  useEffect(() => { const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, d?.settings?.on ? 4000 : 20000); return () => clearInterval(t); }, [d?.settings?.on]);

  async function save(patch, okMsg) {
    setBusy(true);
    try { await api('/api/live', { method: 'POST', body: { t: 'settings', ...patch } }); await load(); if (okMsg) say(okMsg); }
    catch (e) { say(e.message, true); }
    setBusy(false);
  }
  async function goLive(on) {
    if (on && !form.source.trim()) { say('Add the YouTube channel ID or link first.', true); document.getElementById('live-src')?.focus(); return; }
    if (!on && !(await ask({ title: 'Go off the air?', body: 'The video comes off the home page and the chat closes. Comments stay.', ok: 'Go off the air' }))) return;
    await save({ on, source: form.source, title: form.title, next: form.next }, on ? 'You’re live on the website.' : 'Off the air.');
  }
  async function act(t, id) { try { await api('/api/live', { method: 'POST', body: { t, id } }); await load(); } catch (e) { say(e.message, true); } }
  async function sayAsClay(e) {
    e.preventDefault(); if (!line.trim()) return;
    try { await api('/api/live', { method: 'POST', body: { t: 'say', body: line, name: user?.name?.split(' ')[0] || 'Clay' } }); setLine(''); await load(); }
    catch (er) { say(er.message, true); }
  }

  const head = <PageHead title="Clay Live" sub="Live video and chat on the home page." />;
  if (err) return <>{head}<Card><p className="err">{err}</p></Card></>;
  if (!d || !form) return <>{head}<p className="muted">Loading…</p></>;
  const s = d.settings;
  const total = Object.values(d.reactions || {}).reduce((a, b) => a + b, 0);
  const changed = form.source !== s.source || form.title !== s.title || form.next !== s.next;
  return (
    <>
      {head}
      <div className={`lv-air${s.on ? ' on' : ''}`}>
        <div className="lv-air-txt">
          <span className="lv-dot" aria-hidden="true" />
          <div><strong>{s.on ? 'You’re live on the website' : 'Off the air'}</strong>
            <span>{s.on ? `${d.viewers} watching · ${d.commentCount} comments · ${total} reactions` : 'The home page says Clay’s out with the cattle.'}</span></div>
        </div>
        <Btn kind={s.on ? 'ghost' : 'primary'} disabled={busy} onClick={() => goLive(!s.on)}>{s.on ? 'Go off the air' : 'Go live'}</Btn>
      </div>

      <div className="lv-grid">
        <Card title="Your YouTube">
          <div className="form">
            <label className="field"><span className="field-l">Channel ID or YouTube link</span>
              <input id="live-src" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} placeholder="UC… or https://youtube.com/live/…" autoComplete="off" spellCheck="false" />
              <small>Best: your channel ID, starting with UC. Paste it once and every live stream shows up by itself. Find it in YouTube under Settings › Advanced settings, or at youtube.com/account_advanced. A link to one stream works too.</small>
            </label>
            <label className="field"><span className="field-l">Title while live <span className="muted">(optional)</span></span>
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Live from the Wharton sale barn" maxLength={120} /></label>
            <label className="field"><span className="field-l">Next live <span className="muted">(optional)</span></span>
              <input value={form.next} onChange={(e) => setForm({ ...form, next: e.target.value })} placeholder="Saturday at 10am" maxLength={120} />
              <small>Shows on the home page while you’re off the air.</small></label>
            <div className="lv-row">
              <label className="lv-check"><input type="checkbox" checked={s.chat} onChange={(e) => save({ chat: e.target.checked }, e.target.checked ? 'Chat is open while you’re live.' : 'Chat is closed.')} /> Let people comment while you’re live</label>
              <span className="spacer" />
              <Btn disabled={busy || !changed} onClick={() => save({ source: form.source, title: form.title, next: form.next }, 'Saved.')}>Save</Btn>
            </div>
          </div>
          {d.embed && (
            <div className="lv-preview">
              <p className="muted small">Preview{s.on ? '' : ' (if you’re not live on YouTube it may say offline)'}</p>
              <div className="lv-frame"><iframe src={`${d.embed}${d.embed.includes('?') ? '&' : '?'}mute=1&rel=0`} title="YouTube preview" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen /></div>
            </div>
          )}
        </Card>

        <Card title="Live chat" right={d.comments.some((c) => !c.hidden) ? <button type="button" className="linkbtn small" onClick={async () => { if (await ask({ title: 'Clear the chat?', body: 'Every comment comes off the home page. You can still show them again here.', ok: 'Clear chat', danger: true })) act('clear'); }}>Clear chat</button> : null}>
          {total > 0 && <p className="lv-reacts">{Object.entries(d.reactions).map(([k, n]) => <span key={k}>{EMOJI[k]} {n}</span>)}</p>}
          <form className="lv-say" onSubmit={sayAsClay}>
            <input value={line} onChange={(e) => setLine(e.target.value)} placeholder="Say something as Clay…" maxLength={300} aria-label="Comment as Clay" />
            <Btn type="submit" small disabled={!line.trim()}>Send</Btn>
          </form>
          {d.comments.length ? (
            <ol className="lv-feed">
              {d.comments.map((c) => (
                <li key={c.id} className={`${c.hidden ? 'is-hidden' : ''}${c.from_clay ? ' is-clay' : ''}`}>
                  <div><strong>{c.name}</strong>{c.from_clay && <span className="lv-badge">Clay</span>} <span className="muted small">{ago(c.at)}{c.likes ? ` · ♥ ${c.likes}` : ''}{c.hidden ? ' · hidden' : ''}</span>
                    <p>{c.body}</p></div>
                  <button type="button" className="linkbtn small" onClick={() => act(c.hidden ? 'show' : 'hide', c.id)}>{c.hidden ? 'Show' : 'Hide'}</button>
                </li>
              ))}
            </ol>
          ) : <p className="muted">No comments yet. They show up here as people post them.</p>}
        </Card>
      </div>
    </>
  );
}
