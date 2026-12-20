// Shared by the admin screens and the HerdYard sync.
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

