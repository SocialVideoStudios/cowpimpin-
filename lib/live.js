import { query, getSetting } from './db';

// Clay Live: YouTube player + the site's own live chat.
export const REACTIONS = ['heart', 'like', 'fire', 'laugh', 'cow', 'clap'];

// Clay pastes a channel ID (UC…) or any YouTube link. Turn it into an embed address.
export function youtubeEmbed(src) {
  const v = String(src || '').trim();
  if (!v) return null;
  const ch = v.match(/(UC[A-Za-z0-9_-]{22})/);
  if (ch && !/[?&]v=|youtu\.be\/|\/live\/[A-Za-z0-9_-]{11}|\/embed\/[A-Za-z0-9_-]{11}|\/shorts\//.test(v)) {
    return `https://www.youtube.com/embed/live_stream?channel=${ch[1]}`;
  }
  const id = v.match(/(?:[?&]v=|youtu\.be\/|\/live\/|\/embed\/|\/shorts\/)([A-Za-z0-9_-]{11})/);
  if (id) return `https://www.youtube.com/embed/${id[1]}`;
  if (/^[A-Za-z0-9_-]{11}$/.test(v)) return `https://www.youtube.com/embed/${v}`;
  return null;
}

export async function liveSettings() {
  const s = (await getSetting('live', {})) || {};
  return { on: Boolean(s.on), source: s.source || '', title: s.title || '', next: s.next || '', chat: s.chat !== false, started_at: s.started_at || null };
}

// Words that get a comment held back. Kept short on purpose; Clay can hide anything else.
const BLOCK = /\b(fuck|shit|bitch|cunt|nigg|fag|whore|slut|retard)\w*/i;
export function cleanComment(text) {
  const t = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (!t) return { error: 'Type a comment first.' };
  if (/https?:\/\/|www\.|\.com\b|\.net\b/i.test(t)) return { error: 'Links aren’t allowed in the chat.' };
  if (BLOCK.test(t)) return { error: 'Please keep it clean.' };
  return { text: t };
}

export async function viewersNow() {
  return Number((await query(`SELECT count(*) c FROM live_viewers WHERE seen > now() - interval '40 seconds'`)).rows[0].c) || 0;
}
