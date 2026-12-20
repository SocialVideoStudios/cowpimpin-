// Mirrors Clay's HerdYard store into the listings table.
// HerdYard is where listings are added and edited. This only reads HerdYard's public
// store feed (the same one the /cattle page shows), so no access code is involved.
import { query, getSetting, setSetting } from './db';
import { matchLevel } from './match';
import { texasNow } from './morning';

export const HY_ACCOUNT = '8047';
const FEED = `https://herdyard.com/api/embed/${HY_ACCOUNT}/catalog?scope=shop&pageSize=all`;
const MIN_GAP_MS = 3 * 60 * 1000; // automatic syncs at most every 3 minutes

const decode = (s) => String(s || '')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#0?39;|&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/\s+/g, ' ').trim();

const UNIT = { head: 'per head', hd: 'per head', pair: 'per pair', lb: 'per lb', pound: 'per lb', cwt: 'per cwt', group: 'per group', lot: 'per group' };

function priceOf(it) {
  if (typeof it.price === 'number' && it.price > 0) {
    const key = String(it.priceType || it.rules?.priceBasis || it.unit || 'head').toLowerCase();
    const unit = Object.keys(UNIT).find((k) => key.includes(k));
    return { price: `$${it.price.toLocaleString('en-US')}`, price_unit: unit ? UNIT[unit] : 'per head' };
  }
  return { price: decode(it.priceLabel) || 'Contact for price', price_unit: null };
}

// A starting category so buyer matching works. Only set when a listing first arrives;
// after that the team can change it in the manager.
function categoryOf(it) {
  if (it.kind === 'genetics') return 'Seed stock';
  if (it.kind === 'beef') return 'Fed/finished';
  // HerdYard's class (Bull, Heifer, Cow, Cow-Calf Pair, Steer...) first, then the title.
  // The write-up is left out: it often mentions bulls or breeding that aren't the class.
  const k = `${it.klass || ''}`.toLowerCase();
  const t = `${k} ${it.title || ''}`.toLowerCase();
  if (/pair/.test(t)) return 'Pairs';
  if (/bull/.test(k) || (!k && /bull/.test(t))) return 'Herd sire';
  if (/heifer/.test(t)) return /bred/.test(t) ? 'Bred heifers' : 'Replacement heifers';
  if (/bred/.test(t)) return 'Bred females';
  if (/cow/.test(t)) return 'Young cows';
  if (/steer|feeder/.test(t)) return 'Feeder';
  if (/stocker/.test(t)) return 'Stocker';
  return null;
}

function rowOf(it) {
  const { price, price_unit } = priceOf(it);
  const images = Array.isArray(it.images) ? it.images : [];
  return {
    hy_id: String(it.id),
    name: decode(it.title) || 'HerdYard listing',
    breed: decode(it.breed) || null,
    head: Number.isFinite(+it.head) && +it.head > 0 ? Math.round(+it.head) : null,
    price, price_unit,
    location: decode(it.location) || null,
    lot: decode(it.lot).replace(/^lot\s*#?\s*/i, '') || null,
    details: decode(it.description).slice(0, 2000) || null,
    photos: images.length || (it.image ? 1 : 0),
    herdyard_url: typeof it.href === 'string' && it.href.startsWith('https://') ? it.href : null,
    image: typeof it.image === 'string' && it.image.startsWith('https://') ? it.image : (images[0] || null),
    sold: Boolean(it.sold) || /sold/i.test(String(it.status || '')),
    listed: /^\d{4}-\d{2}-\d{2}$/.test(String(it.listedAt || '')) ? it.listedAt : null,
  };
}

export async function fetchStore() {
  const res = await fetch(FEED, { cache: 'no-store', headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`HerdYard's store didn't answer (HTTP ${res.status}).`);
  const d = await res.json();
  if (!d || !Array.isArray(d.items)) throw new Error("HerdYard's store sent something unexpected.");
  return d.items.filter((it) => it && it.id);
}

// Returns { ok, added, updated, removed, total, last, skipped? }
export async function syncListings({ force = false } = {}) {
  const prev = (await getSetting('herdyard_sync')) || {};
  if (!force && prev.last && Date.now() - Date.parse(prev.last) < MIN_GAP_MS) return { ...prev, ok: true, skipped: true };

  const items = await fetchStore();
  const existing = (await query('SELECT id, hy_id, status, hy_sold, hy_removed FROM listings WHERE hy_id IS NOT NULL')).rows;
  const byHy = new Map(existing.map((r) => [r.hy_id, r]));
  const seen = new Set();
  let added = 0, updated = 0, removed = 0;
  const fresh = []; // new, unsold listings to match against buyer wish lists

  for (const it of items) {
    const r = rowOf(it);
    if (seen.has(r.hy_id)) continue;
    seen.add(r.hy_id);
    const cur = byHy.get(r.hy_id);
    if (!cur) {
      const ins = await query(
        `INSERT INTO listings (hy_id, name, category, breed, head, price, price_unit, location, lot, details, photos,
           herdyard_url, image, status, sold_date, still_posted, hy_sold, hy_history, synced_at, listed_on)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,false,$16,$16,now(),COALESCE($17::date, CURRENT_DATE))
         ON CONFLICT (hy_id) WHERE hy_id IS NOT NULL DO NOTHING
         RETURNING id, name, category, breed, head, status`,
        [r.hy_id, r.name, categoryOf(it), r.breed, r.head, r.price, r.price_unit, r.location, r.lot, r.details, r.photos,
          r.herdyard_url, r.image, r.sold ? 'Sold' : 'Available', r.sold ? (r.listed || texasNow().day) : null, r.sold, r.listed]
      );
      added++;
      if (ins.rows[0] && ins.rows[0].status === 'Available') fresh.push(ins.rows[0]);
      continue;
    }
    // Status only follows HerdYard when HerdYard's sold flag changes, so "Pending" set here sticks.
    let status = null, soldDate = null, stillPosted = null;
    if (r.sold && !cur.hy_sold) { status = 'Sold'; soldDate = new Date().toISOString().slice(0, 10); stillPosted = true; }
    if (!r.sold && cur.hy_sold) { status = 'Available'; stillPosted = false; }
    await query(
      `UPDATE listings SET name=$2, breed=$3, head=$4, price=$5, price_unit=$6, location=$7, lot=$8, details=$9, photos=$10,
         herdyard_url=$11, image=$12, hy_sold=$13, hy_removed=false, synced_at=now(), updated_at=now(),
         status=COALESCE($14, status),
         sold_date=CASE WHEN $14::text = 'Sold' THEN $15::date WHEN $14::text = 'Available' THEN NULL ELSE sold_date END,
         still_posted=COALESCE($16, still_posted), listed_on=COALESCE($17::date, listed_on)
       WHERE id=$1`,
      [cur.id, r.name, r.breed, r.head, r.price, r.price_unit, r.location, r.lot, r.details, r.photos,
        r.herdyard_url, r.image, r.sold, status, soldDate, stillPosted, r.listed]
    );
    updated++;
  }
  // Gone from HerdYard: keep the record (deals and notes point at it) but flag it.
  for (const cur of existing) {
    if (!seen.has(cur.hy_id) && !cur.hy_removed) {
      await query('UPDATE listings SET hy_removed=true, synced_at=now(), updated_at=now() WHERE id=$1', [cur.id]);
      removed++;
    }
  }

  const calls = fresh.length ? await queueMatchCalls(fresh) : 0;
  const out = { ok: true, added, updated, removed, calls, total: seen.size, last: new Date().toISOString() };
  await setSetting('herdyard_sync', out);
  return out;
}

// New cattle on HerdYard: put every buyer whose wish list is a strong match on Clay's call list.
// One call per buyer, naming every new group that fits them.
async function queueMatchCalls(listings) {
  const buyers = (await query('SELECT * FROM buyers')).rows;
  const open = (await query('SELECT buyer_id, listing_id FROM tasks WHERE NOT done AND buyer_id IS NOT NULL AND listing_id IS NOT NULL')).rows;
  const have = new Set(open.map((t) => `${t.buyer_id}:${t.listing_id}`));
  const today = texasNow().day;
  let n = 0;
  for (const b of buyers) {
    const fits = listings.filter((l) => matchLevel(l, b) === 'Strong' && !have.has(`${b.id}:${l.id}`));
    if (!fits.length) continue;
    const names = fits.map((l) => `${l.name}${l.head ? ` (${l.head} hd)` : ''}`);
    const reason = `New on HerdYard: ${names.slice(0, 3).join('; ')}${names.length > 3 ? `; +${names.length - 3} more` : ''}`;
    await query(
      `INSERT INTO tasks (person, phone, reason, kind, due, done, buyer_id, listing_id) VALUES ($1,$2,$3,'Match',$4,false,$5,$6)`,
      [b.name, b.phone || null, reason.slice(0, 300), today, b.id, fits[0].id]
    );
    n++;
  }
  return n;
}
