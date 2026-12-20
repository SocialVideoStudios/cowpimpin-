import { CATEGORIES, SOURCES, STAGES, PRICED_BY } from './store';

export const LISTING_FIELDS = [
  { k: 'name', label: 'Group name', req: true, placeholder: 'Brangus bred heifers' },
  { k: 'category', label: 'Category', type: 'select', options: CATEGORIES, half: true },
  { k: 'breed', label: 'Breed', half: true, placeholder: 'Brangus' },
  { k: 'head', label: 'Head count', type: 'number', half: true },
  { k: 'status', label: 'Status', type: 'select', options: ['Available', 'Pending', 'Sold'], blank: false, default: 'Available', half: true },
  { k: 'price', label: 'Price', half: true, placeholder: '$2,450' },
  { k: 'price_unit', label: 'Priced', type: 'select', options: ['per head', 'per pair', 'per lb', 'per cwt', 'per group'], half: true },
  { k: 'avg_weight', label: 'Avg weight (lb)', type: 'number', half: true },
  { k: 'age', label: 'Age or mouth', half: true, placeholder: '3–6 yr' },
  { k: 'bred_to', label: 'Bred to', half: true, placeholder: 'Angus bull' },
  { k: 'calving', label: 'Calving window', half: true, placeholder: 'Feb–Mar' },
  { k: 'location', label: 'Location', half: true, placeholder: 'Wharton, TX' },
  { k: 'details', label: 'Short description', half: true, placeholder: 'Shows under the name' },
  { k: 'reg_assoc', label: 'Registration association', half: true },
  { k: 'reg_no', label: 'Registration numbers', half: true },
  { k: 'sire', label: 'Sire', half: true },
  { k: 'dam', label: 'Dam', half: true },
  { k: 'epds', label: 'EPDs', half: true },
  { k: 'lot', label: 'Catalog lot #', half: true },
  { k: 'photos', label: 'Photos', type: 'number', half: true },
  { k: 'videos', label: 'Videos', type: 'number', half: true },
  { k: 'herdyard_url', label: 'HerdYard listing link', placeholder: 'https://… (the link with price you share in DMs)' },
  { k: 'notes', label: 'Write-up / notes', type: 'textarea' },
];

// Team-only details on a HerdYard listing. Everything else comes from HerdYard.
const BROKER_KEYS = ['category', 'status', 'avg_weight', 'age', 'bred_to', 'calving', 'reg_assoc', 'reg_no', 'sire', 'dam', 'epds', 'videos', 'notes'];
export const BROKER_LISTING_FIELDS = BROKER_KEYS.map((k) => {
  const f = LISTING_FIELDS.find((x) => x.k === k);
  return k === 'notes' ? { ...f, label: 'Team notes' } : f;
});

export const BUYER_FIELDS = [
  { k: 'name', label: 'Name', req: true },
  { k: 'phone', label: 'Phone', type: 'tel', half: true },
  { k: 'email', label: 'Email', type: 'email', half: true },
  { k: 'town', label: 'Town', half: true, placeholder: 'Edna, TX' },
  { k: 'source', label: 'Where they found Clay', type: 'select', options: SOURCES, half: true },
  { k: 'referrer', label: 'Referred by', half: true, placeholder: 'Name, or None' },
  { k: 'pays', label: 'Pays', type: 'select', options: ['New', 'On time', 'Slow'], blank: false, default: 'New', half: true },
  { k: 'categories', label: 'Looking for (categories)', placeholder: 'Bred heifers, Pairs', hint: 'Used to match them to new listings.' },
  { k: 'looking_for', label: 'Wish list details', placeholder: 'Brangus or baldy, calve by spring' },
  { k: 'head_min', label: 'Head, from', type: 'number', half: true },
  { k: 'head_max', label: 'Head, up to', type: 'number', half: true },
  { k: 'weight_age', label: 'Weight / age', half: true },
  { k: 'haul_limit', label: 'Will haul up to (mi)', type: 'number', half: true },
  { k: 'miles', label: "Miles from Clay's pens", type: 'number', half: true },
  { k: 'freight', label: 'Freight per load (est.)', half: true },
];

export const LEAD_FIELDS = [
  { k: 'name', label: 'Buyer name', req: true },
  { k: 'phone', label: 'Phone', type: 'tel', half: true },
  { k: 'email', label: 'Email', type: 'email', half: true },
  { k: 'source', label: 'Where they found Clay', type: 'select', options: SOURCES, req: true, half: true },
  { k: 'referrer', label: 'Referred by', req: true, half: true, placeholder: 'Name, or None', hint: 'Needed to pay the $50/head finder’s fee.' },
  { k: 'wants', label: 'What they want', type: 'textarea', rows: 2 },
];

export const TASK_FIELDS = [
  { k: 'person', label: 'Who to call', req: true },
  { k: 'phone', label: 'Phone', type: 'tel', half: true },
  { k: 'kind', label: 'Why', type: 'select', options: ['Match', 'Wants a price', 'New lead', 'Follow-up', 'Seller'], blank: false, default: 'Follow-up', half: true },
  { k: 'reason', label: 'Note', placeholder: 'Asked about Lot 7' },
  { k: 'due', label: 'Call by', type: 'date', half: true },
];

export const SELLER_FIELDS = [
  { k: 'name', label: 'Seller name', req: true },
  { k: 'phone', label: 'Phone', type: 'tel', half: true },
  { k: 'email', label: 'Email', type: 'email', half: true },
  { k: 'town', label: 'Town', placeholder: 'El Campo, TX' },
  { k: 'notes', label: 'Notes', type: 'textarea', rows: 2 },
];

export const dealFields = (listings, buyers) => [
  { k: 'title', label: 'Deal name', req: true, placeholder: 'Baldy pairs to [buyer]' },
  { k: 'listing_id', label: 'Listing', type: 'select', options: listings.map((l) => ({ value: l.id, label: `${l.name} · ${l.head ?? '?'} hd` })), half: true },
  { k: 'buyer_id', label: 'Buyer', type: 'select', options: buyers.map((b) => ({ value: b.id, label: b.name })), half: true },
  { k: 'stage', label: 'Stage', type: 'select', options: STAGES, blank: false, default: 'Offer', half: true },
  { k: 'priced_by', label: 'Priced by', type: 'select', options: PRICED_BY, blank: false, default: 'Per head', half: true },
  { k: 'price', label: 'Price ($)', type: 'money', half: true },
  { k: 'head', label: 'Head / pairs', type: 'number', half: true },
  { k: 'pay_weight', label: 'Pay weight per head (lb)', type: 'number', half: true, hint: 'For per-pound or per-cwt deals.' },
  { k: 'shrink_pct', label: 'Shrink %', type: 'number', half: true },
  { k: 'deposit', label: 'Deposit ($)', type: 'money', half: true },
  { k: 'deposit_due', label: 'Deposit due', type: 'date', half: true },
  { k: 'deposit_paid', label: 'Deposit received', type: 'check', half: true },
  { k: 'commission', label: "Clay's commission ($)", type: 'money', half: true },
  { k: 'referrer', label: 'Referred by', half: true, placeholder: 'Name, or None', hint: '$50 a head finder’s fee.' },
  { k: 'closed_on', label: 'Closed on', type: 'date', half: true },
  { k: 'notes', label: 'Notes', type: 'textarea', rows: 2 },
];

export const loadFields = (deals) => [
  { k: 'deal_id', label: 'Deal', type: 'select', options: deals.map((d) => ({ value: d.id, label: d.title })) },
  { k: 'pickup_date', label: 'Pickup date', type: 'date', half: true },
  { k: 'pickup_time', label: 'Time', half: true, placeholder: '7:00 AM' },
  { k: 'route_from', label: 'From', half: true, placeholder: 'Wharton, TX' },
  { k: 'route_to', label: 'To', half: true, placeholder: 'Town, TX' },
  { k: 'trucker', label: 'Trucker', half: true, placeholder: 'Name, or Buyer hauls' },
  { k: 'trucker_phone', label: 'Trucker phone', type: 'tel', half: true },
  { k: 'miles', label: 'Miles', type: 'number', half: true },
  { k: 'freight', label: 'Freight ($)', type: 'money', half: true },
  { k: 'head_loaded', label: 'Head loaded', type: 'number', half: true },
  { k: 'status', label: 'Status', type: 'select', options: ['Scheduled', 'Loaded', 'Delivered'], blank: false, default: 'Scheduled', half: true },
];

export const SPEND_FIELDS = [
  { k: 'spent_on', label: 'Date', type: 'date', req: true, half: true },
  { k: 'amount', label: 'Amount ($)', type: 'money', req: true, half: true },
  { k: 'platform', label: 'Platform', type: 'select', options: ['Facebook', 'Instagram', 'TikTok', 'YouTube', 'Website', 'HerdYard', 'Photo / video', 'Printing', 'Other'], half: true },
  { k: 'note', label: 'What for', half: true, placeholder: 'Boosted post, Anna shoot…' },
];

export const purchaseFields = (sellers, listings) => [
  { k: 'seller_id', label: 'Seller', type: 'select', options: sellers.map((s) => ({ value: s.id, label: s.name })), req: true },
  { k: 'description', label: 'Cattle bought', req: true, placeholder: 'Baldy pairs · 25 pairs' },
  { k: 'listing_id', label: 'Listing it became', type: 'select', options: listings.map((l) => ({ value: l.id, label: l.name })), half: true },
  { k: 'head', label: 'Head', type: 'number', half: true },
  { k: 'cost', label: 'Clay paid ($)', type: 'money', half: true },
  { k: 'bought_on', label: 'Bought on', type: 'date', half: true },
  { k: 'due_on', label: 'Seller to be paid by', type: 'date', half: true },
  { k: 'seller_paid', label: 'Seller has been paid', type: 'check', half: true },
];

export const SHOOT_FIELDS = (listings) => [
  { k: 'listing_id', label: 'Listing', type: 'select', options: listings.map((l) => ({ value: l.id, label: l.name })) },
  { k: 'shoot_date', label: 'Day', type: 'date', half: true },
  { k: 'shoot_time', label: 'Time', half: true, placeholder: '9:00 AM' },
  { k: 'place', label: 'Where', half: true },
  { k: 'who', label: 'Who shoots', half: true, default: 'Anna' },
  { k: 'status', label: 'Status', type: 'select', options: ['Booked', 'To book', 'Done'], blank: false, default: 'Booked', half: true },
];

export const MARKET_FIELDS = [
  { k: 'class', label: 'Class', req: true, placeholder: 'Bred cows · 3–5 yr' },
  { k: 'weight', label: 'Weight', half: true, placeholder: '1,000–1,200 lb' },
  { k: 'barn', label: 'Sale barn / report', half: true },
  { k: 'price_range', label: 'Price range', half: true, placeholder: '$2,100–2,400 /hd' },
  { k: 'report_date', label: 'Report date', type: 'date', half: true },
  { k: 'url', label: 'Report link', placeholder: 'https://…' },
];
