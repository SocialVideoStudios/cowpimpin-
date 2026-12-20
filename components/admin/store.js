'use client';
import { createContext, useContext } from 'react';

export const Ctx = createContext(null);
export const useAdmin = () => useContext(Ctx);

export const TABLE_NAMES = [
  'listings', 'buyers', 'buyer_notes', 'leads', 'tasks', 'sellers', 'submissions',
  'purchases', 'deals', 'loads', 'spend', 'shoots', 'market_prices',
];

export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(path, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
    cache: 'no-store',
  });
  let data = {};
  try { data = await res.json(); } catch {}
  if (!res.ok) {
    const e = new Error(data.error || `Request failed (${res.status}).`);
    e.status = res.status;
    throw e;
  }
  return data;
}

// ---------- business rules shared by the screens ----------
export const CATEGORIES = [
  'Bred females', 'Bred heifers', 'Pairs', 'Replacement heifers', 'Young cows', 'Herd sire', 'Registered',
  'Seed stock', 'Commercial', 'Stocker', 'Feeder', 'Fed/finished', 'Show',
];
export const SOURCES = ['Facebook', 'Cattle Alert', 'Messenger', 'Instagram', 'TikTok', 'YouTube', 'Website', 'HerdYard', 'Call / text', 'Referral', 'Other'];
export const STAGES = ['Offer', 'Deposit', 'Paperwork', 'Shipped', 'Paid'];
export const PRICED_BY = ['Per head', 'Per pair', 'Per pound', 'Per cwt', 'Per group'];
export const FINDERS_FEE = 50;

export function dealTotal(d) {
  const price = Number(d.price) || 0;
  const head = Number(d.head) || 0;
  const w = Number(d.pay_weight) || 0;
  const shrink = 1 - (Number(d.shrink_pct) || 0) / 100;
  switch (d.priced_by) {
    case 'Per pound': return price * w * shrink * head;
    case 'Per cwt': return (price / 100) * w * shrink * head;
    case 'Per group': return price;
    default: return price * head;
  }
}
export const hasReferrer = (r) => r && !/^(none|no|n\/a|-)$/i.test(String(r).trim());
export const referralFee = (d) => (hasReferrer(d.referrer) ? (Number(d.head) || 0) * FINDERS_FEE : 0);

// How well a buyer's wish list fits a listing: 'Strong', 'Close' or null.
export function matchLevel(listing, buyer) {
  if (!listing || !buyer) return null;
  const want = `${buyer.categories || ''} ${buyer.looking_for || ''}`.toLowerCase();
  const cat = (listing.category || '').toLowerCase();
  const words = `${cat} ${listing.name || ''} ${listing.breed || ''}`.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3);
  const catHit = (cat && want.includes(cat)) || words.some((w) => want.includes(w));
  if (!catHit) return null;
  const h = Number(listing.head) || 0;
  const min = buyer.head_min ?? null; const max = buyer.head_max ?? null;
  const headOk = !h || ((min === null || h >= min * 0.6) && (max === null || h <= max * 1.5));
  if (!headOk) return null;
  const exact = !h || ((min === null || h >= min) && (max === null || h <= max));
  return exact ? 'Strong' : 'Close';
}

export function byId(rows) {
  const m = new Map();
  for (const r of rows || []) m.set(r.id, r);
  return m;
}

export function monthStart() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}
