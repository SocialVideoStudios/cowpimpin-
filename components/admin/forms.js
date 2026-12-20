import BuyerPicker from './buyer-picker';
import SellerPicker from './seller-picker';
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
// Cattle details live in HerdYard. The manager keeps only what the team uses.
const BROKER_KEYS = ['category', 'status', 'notes'];
export const BROKER_LISTING_FIELDS = BROKER_KEYS.map((k) => {
  const f = LISTING_FIELDS.find((x) => x.k === k);
  return k === 'notes' ? { ...f, label: 'Team notes' } : f;
});

export const BREEDS = ['Angus', 'Red Angus', 'Brangus', 'Brahman', 'Hereford', 'Baldy / F1', 'Charolais', 'Beefmaster', 'Simmental', 'Crossbred'];
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WANT_CATEGORIES = CATEGORIES;

export const BUYER_FIELDS = [
  { k: 's1', type: 'section', label: 'Contact' },
  { k: 'name', label: 'Name', req: true },
  { k: 'phone', label: 'Phone', type: 'tel', half: true },
  { k: 'email', label: 'Email', type: 'email', half: true },
  { k: 'contact_pref', label: 'Best way to reach them', type: 'seg', options: ['Call', 'Text', 'Messenger', 'Email'], half: true },
  { k: 'best_time', label: 'Best time', type: 'seg', options: ['Mornings', 'Midday', 'Evenings'], half: true },
  { k: 'town', label: 'Town', half: true, placeholder: 'Edna, TX' },
  { k: 'source', label: 'Where they found Clay', type: 'select', options: SOURCES, half: true },
  { k: 'referrer', label: 'Referred by', placeholder: 'Name, or None' },

  { k: 's2', type: 'section', label: 'What they want', hint: 'New listings are matched to buyers using these.' },
  { k: 'categories', label: 'Kinds of cattle', type: 'chips', options: WANT_CATEGORIES },
  { k: 'head_min', label: 'Head, from', type: 'number', half: true },
  { k: 'head_max', label: 'Head, up to', type: 'number', half: true },
  { k: 'max_price', label: 'Pays up to (per head)', type: 'money', half: true, placeholder: '$2,500' },
  { k: 'weight_age', label: 'Weight / age', half: true, placeholder: '500–600 lb, 3–5 yr' },
  { k: 'breeds_ok', label: 'Breeds they like', type: 'chips', options: BREEDS },
  { k: 'breeds_no', label: "Breeds they won't take", type: 'chips', options: BREEDS },
  { k: 'looking_for', label: 'Anything else', placeholder: 'Calve by spring, gentle, likes video first' },

  { k: 's3', type: 'section', label: 'How they buy' },
  { k: 'buyer_type', label: 'Buyer type', type: 'seg', options: ['Repeat', 'Seasonal', 'One-time'] },
  { k: 'months', label: 'Months they usually buy', type: 'chips', options: MONTHS, when: (v) => v.buyer_type === 'Seasonal', hint: 'Clay gets a reminder 3 weeks before.' },
  { k: 'need_by', label: 'When they need cattle', type: 'seg', options: ['Now', 'This season', 'By a date', 'Just looking'] },
  { k: 'need_date', label: 'Need them by', type: 'date', half: true, when: (v) => v.need_by === 'By a date' },
  { k: 'status', label: 'Status', type: 'seg', options: ['Active', 'Paused', 'Done'], blank: false, default: 'Active', hint: 'Paused and Done buyers are left out of matches.' },
  { k: 'paused_until', label: 'Paused until', type: 'date', half: true, when: (v) => v.status === 'Paused', hint: 'They come back on the call list that day.' },

  { k: 's4', type: 'section', label: 'About them' },
  { k: 'operation', label: 'Operation', type: 'seg', options: ['Cow-calf', 'Stocker', 'Feedlot', 'Registered', 'Show'] },
  { k: 'rating', label: 'Rating', type: 'seg', options: [{ value: '1', label: '★' }, { value: '2', label: '★★' }, { value: '3', label: '★★★' }], hint: 'How good a buyer they are. Top buyers are called first.' },
  { k: 'pays', label: 'Pays', type: 'seg', options: ['New', 'On time', 'Slow'], blank: false, default: 'New' },

  { k: 's5', type: 'section', label: 'Hauling' },
  { k: 'haul_limit', label: 'Will haul up to (mi)', type: 'number', half: true },
  { k: 'miles', label: "Miles from Clay's pens", type: 'number', half: true },
  { k: 'freight', label: 'Freight per load (est.)', half: true },
  { k: 'no_texts', label: 'Do not text (they replied STOP or asked not to)', type: 'check' },
];

// Adding a buyer: just the basics. Everything else lives on their page.
const QUICK = ['name', 'phone', 'town', 'categories', 'head_min', 'head_max', 'buyer_type'];
export const BUYER_QUICK_FIELDS = QUICK.map((k) => BUYER_FIELDS.find((f) => f.k === k));

export const LEAD_FIELDS = [
  { k: 'kind', label: 'They want to', type: 'seg', options: [{ value: 'Buyer', label: 'Buy cattle' }, { value: 'Seller', label: 'Sell cattle' }], req: true },
  { k: 'name', label: 'Name', req: true },
  { k: 'phone', label: 'Phone', type: 'tel', half: true },
  { k: 'email', label: 'Email', type: 'email', half: true },
  { k: 'source', label: 'Where they found Clay', type: 'select', options: SOURCES, req: true, half: true },
  { k: 'referrer', label: 'Referred by', req: true, half: true, placeholder: 'Name, or None', hint: 'Whoever sent them gets the $50/head finder’s fee.' },
  { k: 'categories', label: 'Kinds of cattle', type: 'chips', options: CATEGORIES, hint: 'So new listings get matched to them.', when: (v) => v.kind !== 'Seller' },
  { k: 'head', label: 'How many head', type: 'number', half: true },
  { k: 'weight', label: 'Average weight', half: true, placeholder: '550 lb', when: (v) => v.kind === 'Seller' },
  { k: 'town', label: 'Where they are', half: true, placeholder: 'Town, TX' },
  { k: 'wants', label: 'Notes', type: 'textarea', rows: 2, placeholder: 'What they want, or what they have' },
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
  { k: 'sell_months', label: 'Months they usually sell', type: 'chips', options: MONTHS, hint: 'Clay gets a call reminder 3 weeks before.' },
  { k: 'notes', label: 'Notes', type: 'textarea', rows: 2 },
];

export const dealFields = (listings, buyers, referrers = []) => [
  { k: 'title', label: 'Deal name', req: true, placeholder: 'Baldy pairs to [buyer]' },
  { k: 'listing_id', label: 'Listing', type: 'select', options: listings.map((l) => ({ value: l.id, label: `${l.name} · ${l.head ?? '?'} hd` })), half: true },
  { k: 'buyer_id', label: 'Buyer', type: 'custom', render: (value, onChange) => <BuyerPicker value={value} onChange={onChange} />, half: true },
  { k: 'stage', label: 'Stage', type: 'select', options: STAGES, blank: false, default: 'Offer', half: true },
  { k: 'priced_by', label: 'Priced by', type: 'select', options: PRICED_BY, blank: false, default: 'Per head', half: true },
  { k: 'price', label: 'Price ($)', type: 'money', half: true },
  { k: 'head', label: 'Head / pairs', type: 'number', half: true },
  { k: 'pay_weight', label: 'Pay weight per head (lb)', type: 'number', half: true, when: (v) => /pound|cwt/i.test(v.priced_by || '') },
  { k: 'shrink_pct', label: 'Shrink %', type: 'number', half: true, when: (v) => /pound|cwt/i.test(v.priced_by || '') },
  { k: 'deposit', label: 'Deposit ($)', type: 'money', half: true },
  { k: 'deposit_due', label: 'Deposit due', type: 'date', half: true, when: (v) => !v.deposit_paid },
  { k: 'deposit_paid', label: 'Deposit received', type: 'check', half: true },
  { k: 'commission', label: "Clay's commission ($)", type: 'money', half: true },
  { k: 'referrer', label: 'Referred by', half: true, placeholder: 'Name, or None', hint: '$50 a head finder’s fee. Shows up on the Referrals page.', suggest: referrers.map((r) => r.name) },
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

export const SPEND_PLATFORMS = ['Facebook', 'Instagram', 'TikTok', 'YouTube', 'Website', 'HerdYard', 'Cattle Alert', 'Photo / video', 'Printing', 'Radio / paper', 'Other'];
// Marketing spend: amount, vendor, what for, and the dates it ran. On the Money page it also asks which listing.
export const spendFields = (listings = [], spend = [], { withListing = true } = {}) => [
  { k: 'amount', label: 'Amount ($)', type: 'money', req: true },
  { k: 'vendor', label: 'Vendor', req: true, placeholder: 'Facebook, Anna Kubala, El Campo Printing…', suggest: [...new Set(spend.map((x) => x.vendor).filter(Boolean))] },
  { k: 'note', label: 'What for', placeholder: 'Boosted post, photo and video shoot…' },
  { k: 'spent_on', label: 'Ran from', type: 'date', req: true, half: true },
  { k: 'ends_on', label: 'To', type: 'date', half: true, hint: 'Leave empty if it was one day.' },
  ...(withListing ? [{ k: 'listing_id', label: 'For which listing', type: 'select', options: [...listings].filter((l) => !l.hy_history).sort((x, y) => (x.status === 'Sold') - (y.status === 'Sold') || String(y.created_at).localeCompare(String(x.created_at))).map((l) => ({ value: String(l.id), label: `${l.name}${l.lot ? ` · Lot ${l.lot}` : ''}` })), blankLabel: 'Not for one listing (general marketing)' }] : []),
];
// Regular costs (HerdYard every month, phone bill…). Vendors you've used before are suggested.
export const costFields = (costs = [], spend = []) => [
  { k: 'vendor', label: 'Paid to', req: true, placeholder: 'HerdYard', suggest: [...new Set([...costs.map((x) => x.vendor), ...spend.map((x) => x.vendor)].filter(Boolean))] },
  { k: 'what', label: 'What for', placeholder: 'Website and listings' },
  { k: 'amount', label: 'Amount ($)', type: 'money', req: true, half: true },
  { k: 'every', label: 'How often', type: 'select', options: ['Week', 'Month', 'Quarter', 'Year'].map((x) => ({ value: x, label: `Every ${x.toLowerCase()}` })), blank: false, default: 'Month', half: true },
  { k: 'started_on', label: 'Started', type: 'date', req: true, half: true },
  { k: 'ended_on', label: 'Stopped', type: 'date', half: true, hint: 'Leave empty while you still pay it.' },
];
export const SPEND_FIELDS = spendFields();

export const purchaseFields = (sellers, listings) => [
  { k: 'seller_id', label: 'Seller', req: true, type: 'custom', render: (value, onChange) => <SellerPicker value={value} onChange={onChange} /> },
  { k: 'description', label: 'Cattle', req: true, placeholder: 'Baldy pairs · 25 pairs' },
  { k: 'listing_id', label: 'Listing', type: 'select', options: listings.map((l) => ({ value: l.id, label: l.name })), half: true },
  { k: 'head', label: 'Head', type: 'number', half: true },
  { k: 'cost', label: 'Seller gets ($)', type: 'money', half: true },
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
