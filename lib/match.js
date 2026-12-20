// Shared by the admin screens and the HerdYard sync.
const list = (v) => String(v || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);

// A listing's price per head, when it can be worked out ("$2,450" per head, or per pair).
export function pricePerHead(listing) {
  const n = parseFloat(String(listing?.price || '').replace(/[$,\s]/g, ''));
  if (!Number.isFinite(n) || n <= 0) return null;
  const u = String(listing.price_unit || 'per head').toLowerCase();
  if (u.includes('head') || u.includes('pair')) return n;
  return null; // per lb, per cwt, per group: can't compare to a per-head budget
}

// Buyers who shouldn't get matches right now.
export function buyerResting(buyer, today = new Date().toISOString().slice(0, 10)) {
  if (!buyer) return true;
  if (buyer.status === 'Done') return true;
  if (buyer.status === 'Paused') return !(buyer.paused_until && String(buyer.paused_until).slice(0, 10) <= today);
  return false;
}

// How well a buyer's wish list fits a listing: 'Strong', 'Close' or null.
export function matchLevel(listing, buyer) {
  if (!listing || !buyer || buyerResting(buyer)) return null;
  const want = `${buyer.categories || ''} ${buyer.looking_for || ''}`.toLowerCase();
  const cat = (listing.category || '').toLowerCase();
  const words = `${cat} ${listing.name || ''} ${listing.breed || ''}`.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3 && w !== 'head');
  const catHit = (cat && want.includes(cat)) || words.some((w) => want.includes(w));
  if (!catHit) return null;
  // Breeds they won't take rule a listing out.
  const breedText = `${listing.breed || ''} ${listing.name || ''}`.toLowerCase();
  if (list(buyer.breeds_no).some((b) => b.split(/[^a-z]+/).filter((w) => w.length > 2 && w !== 'f1').some((w) => breedText.includes(w)))) return null;
  const h = Number(listing.head) || 0;
  const min = buyer.head_min ?? null; const max = buyer.head_max ?? null;
  const headOk = !h || ((min === null || h >= min * 0.6) && (max === null || h <= max * 1.5));
  if (!headOk) return null;
  let exact = !h || ((min === null || h >= min) && (max === null || h <= max));
  // Price: well over budget is out; a little over is only "Close".
  const p = pricePerHead(listing); const cap = Number(buyer.max_price) || 0;
  if (p && cap) {
    if (p > cap * 1.15) return null;
    if (p > cap) exact = false;
  }
  return exact ? 'Strong' : 'Close';
}

// Who to call first: strong matches, then rating, then repeat buyers.
export function buyerRank(b) {
  return (Number(b.rating) || 0) * 10 + (b.buyer_type === 'Repeat' ? 5 : b.buyer_type === 'Seasonal' ? 3 : 0);
}
