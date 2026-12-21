'use client';
import { createContext, useContext } from 'react';

export const Ctx = createContext(null);
export const useAdmin = () => useContext(Ctx);

export const TABLE_NAMES = [
  'listings', 'buyers', 'buyer_notes', 'leads', 'tasks', 'sellers', 'submissions',
  'purchases', 'deals', 'loads', 'spend', 'shoots', 'market_prices', 'sends', 'referrers', 'referrals', 'pipeline', 'costs',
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

// One rule for "a sale" everywhere: any deal past the offer stage, dated by its sale date.
export function isSale(d) { return Boolean(d) && d.stage !== 'Offer'; }
export function saleDate(d) { return String(d?.closed_on || d?.created_at || '').slice(0, 10); }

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

// Matching lives in lib/match.js so the server can use it when HerdYard listings sync.
export { matchLevel, pricePerHead, buyerRank, buyerResting } from '@/lib/match';
import { matchLevel } from '@/lib/match';

// Finds a buyer already on file with the same phone or email (or exact name).
const digits = (p) => String(p || '').replace(/\D/g, '').slice(-10);
export function findDuplicate(buyers, { phone, email, name }, exceptId) {
  const ph = digits(phone); const em = String(email || '').trim().toLowerCase(); const nm = String(name || '').trim().toLowerCase();
  return buyers.find((b) => b.id !== exceptId && (
    (ph.length === 10 && digits(b.phone) === ph) || (em && String(b.email || '').trim().toLowerCase() === em) || (nm && b.name.trim().toLowerCase() === nm)
  )) || null;
}

// "3 days ago" style text for a buyer's last contact.
export function lastTalk(b) {
  const t = b.last_contact ? Date.parse(b.last_contact) : null;
  if (!t) return 'Not yet';
  const days = Math.floor((Date.now() - t) / 864e5);
  if (days < 1) return 'Today'; if (days === 1) return 'Yesterday';
  if (days < 60) return `${days} days ago`;
  return `${Math.round(days / 30)} months ago`;
}

// Regular costs: how many times one comes due between two dates, and what that adds up to.
const STEP = { Week: [0, 7], Month: [1, 0], Quarter: [3, 0], Year: [12, 0] };
export function costInPeriod(c, from, to) {
  const [months, days] = STEP[c.every] || STEP.Month;
  const start = String(c.started_on || '').slice(0, 10);
  const end = [String(c.ended_on || '').slice(0, 10), to].filter(Boolean).sort()[0];
  if (!start) return 0;
  let n = 0; const d = new Date(`${start}T12:00:00`); let guard = 0;
  while (guard++ < 2000) {
    const iso = d.toISOString().slice(0, 10);
    if (iso > end) break;
    if (iso >= from) n++;
    if (months) d.setMonth(d.getMonth() + months); else d.setDate(d.getDate() + days);
  }
  return n * (Number(c.amount) || 0);
}
export function monthlyRate(c) {
  const a = Number(c.amount) || 0;
  return { Week: (a * 52) / 12, Month: a, Quarter: a / 3, Year: a / 12 }[c.every] ?? a;
}

// Marketing spent on one listing.
export function listingSpend(listingId, data) {
  return listingId ? data.spend.filter((s) => s.listing_id === listingId).reduce((a, s) => a + (Number(s.amount) || 0), 0) : 0;
}

// What Clay made on a deal. Bought-and-sold: sale − what he paid − freight − finder's fee − marketing.
// Brokered: his commission − finder's fee − marketing on that listing. Returns null when there isn't enough to tell.
export function dealProfit(d, data) {
  const fee = referralFee(d) + listingSpend(d.listing_id, data);
  const freight = data.loads.filter((l) => l.deal_id === d.id).reduce((a, l) => a + (Number(l.freight) || 0), 0);
  const cost = d.listing_id ? data.purchases.filter((p) => p.listing_id === d.listing_id).reduce((a, p) => a + (Number(p.cost) || 0), 0) : 0;
  if (cost > 0) { const t = dealTotal(d); return t ? t - cost - freight - fee : null; }
  if (Number(d.commission) > 0) return Number(d.commission) - fee;
  return null;
}

// For sale first, then pending, then sold (newest first).
const STATUS_ORDER = { Available: 0, Pending: 1, Sold: 2 };
export function listingOrder(a, b) {
  const s = (STATUS_ORDER[a.status] ?? 3) - (STATUS_ORDER[b.status] ?? 3);
  if (s) return s;
  if (a.status === 'Sold') return String(b.sold_date || '').localeCompare(String(a.sold_date || ''));
  return String(b.created_at || '').localeCompare(String(a.created_at || ''));
}

// Listings for sale that fit what a website lead asked for (treated like a buyer's wish list).
export function leadMatches(lead, listings) {
  if (!lead || lead.kind === 'Seller' || !(lead.categories || lead.wants)) return [];
  const asBuyer = { status: 'Active', categories: lead.categories || '', looking_for: lead.categories ? '' : lead.wants || '', head_min: lead.head ? Math.round(lead.head * 0.75) : null, head_max: lead.head ? Math.round(lead.head * 1.25) : null };
  return listings.filter((l) => l.status === 'Available' && matchLevel(l, asBuyer));
}

// A referral's payout: head sold × rate (Clay pays $50 a head).
export const referralPayout = (r) => (Number(r.head) || 0) * (Number(r.rate) || FINDERS_FEE);

export function byId(rows) {
  const m = new Map();
  for (const r of rows || []) m.set(r.id, r);
  return m;
}

export function monthStart() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}
