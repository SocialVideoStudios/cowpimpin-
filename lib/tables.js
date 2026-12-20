// What the admin API may read and write. Only these tables and columns are ever touched,
// and every value is converted to its column type before it reaches the database.
const T = {
  listings: {
    order: 'created_at DESC',
    cols: {
      name: 'text!', category: 'text', breed: 'text', head: 'int', price: 'text', price_unit: 'text',
      status: 'text', sold_date: 'date', details: 'text', location: 'text', bred_to: 'text', calving: 'text',
      avg_weight: 'int', age: 'text', reg_assoc: 'text', reg_no: 'text', sire: 'text', dam: 'text', epds: 'text',
      lot: 'text', photos: 'int', videos: 'int', still_posted: 'bool', herdyard_url: 'text', notes: 'text',
      hold_buyer_id: 'int', hold_until: 'date', seller_id: 'int', listed_on: 'date',
    },
  },
  buyers: {
    order: 'name ASC',
    cols: {
      name: 'text!', phone: 'text', email: 'text', town: 'text', source: 'text', referrer: 'text',
      looking_for: 'text', categories: 'text', head_min: 'int', head_max: 'int', weight_age: 'text',
      haul_limit: 'int', miles: 'int', freight: 'text', pays: 'text', notes: 'text',
      buyer_type: 'text', months: 'text', need_by: 'text', need_date: 'date', max_price: 'num', status: 'text',
      paused_until: 'date', last_contact: 'text', operation: 'text', breeds_ok: 'text', breeds_no: 'text',
      contact_pref: 'text', best_time: 'text', rating: 'int', no_texts: 'bool',
    },
  },
  buyer_notes: { order: 'created_at DESC', cols: { buyer_id: 'int!', author: 'text', body: 'text!' } },
  leads: {
    order: 'created_at DESC',
    cols: {
      name: 'text!', phone: 'text', email: 'text', source: 'text!', referrer: 'text!', wants: 'text',
      listing_id: 'int', buyer_id: 'int', status: 'text',
      categories: 'text', head: 'int', town: 'text', referrer_phone: 'text',
      kind: 'text', seller_id: 'int', weight: 'text',
    },
  },
  tasks: {
    order: 'done ASC, due ASC NULLS LAST, created_at DESC',
    cols: { person: 'text!', phone: 'text', reason: 'text', kind: 'text', due: 'date', done: 'bool', buyer_id: 'int', listing_id: 'int', seller_id: 'int' },
  },
  sellers: { order: 'name ASC', cols: { name: 'text!', phone: 'text', email: 'text', town: 'text', notes: 'text', sell_months: 'text' } },
  pipeline: { order: 'created_at DESC', cols: { lead_id: 'int', seller_id: 'int', listing_id: 'int', stage: 'text', notes: 'text', done_on: 'date' } },
  submissions: {
    order: 'created_at DESC',
    cols: { name: 'text!', phone: 'text', email: 'text', kind: 'text', head: 'int', weight: 'text', location: 'text', notes: 'text', status: 'text', listing_id: 'int', seller_id: 'int' },
  },
  purchases: {
    order: 'bought_on DESC NULLS LAST, created_at DESC',
    cols: {
      seller_id: 'int', listing_id: 'int', description: 'text', head: 'int', cost: 'num', bought_on: 'date',
      seller_paid: 'bool', paid_on: 'date', due_on: 'date', notes: 'text',
    },
  },
  deals: {
    order: 'created_at DESC',
    cols: {
      title: 'text!', listing_id: 'int', buyer_id: 'int', stage: 'text', priced_by: 'text', price: 'num',
      head: 'int', pay_weight: 'num', shrink_pct: 'num', deposit: 'num', deposit_due: 'date', deposit_paid: 'bool',
      commission: 'num', referrer: 'text', referral_paid: 'bool', referral_paid_on: 'date', referral_check: 'text',
      closed_on: 'date', papers: 'json', notes: 'text',
    },
  },
  loads: {
    order: 'pickup_date DESC NULLS LAST',
    cols: {
      deal_id: 'int', pickup_date: 'date', pickup_time: 'text', route_from: 'text', route_to: 'text', trucker: 'text',
      trucker_phone: 'text', miles: 'int', freight: 'num', head_loaded: 'int', status: 'text', notes: 'text', followup_done: 'bool',
    },
  },
  sends: {
    order: 'sent_at DESC',
    cols: { listing_id: 'int!', buyer_id: 'int!', channel: 'text', interest: 'text', by_name: 'text', sent_at: 'text' },
  },
  referrers: {
    order: 'name ASC',
    cols: { name: 'text!', phone: 'text', email: 'text', notes: 'text' },
  },
  referrals: {
    order: 'created_at DESC',
    cols: { referrer_id: 'int!', buyer_id: 'int', listing_id: 'int', deal_id: 'int', head: 'int', rate: 'num', status: 'text', paid_on: 'date', check_no: 'text', notes: 'text', lead_id: 'int', seller_id: 'int' },
  },
  spend: { order: 'spent_on DESC', cols: { spent_on: 'date', platform: 'text', amount: 'num!', note: 'text', listing_id: 'int', vendor: 'text', ends_on: 'date' } },
  costs: { order: 'ended_on DESC NULLS FIRST, vendor ASC', cols: { vendor: 'text!', what: 'text', amount: 'num!', every: 'text', started_on: 'date', ended_on: 'date', notes: 'text' } },
  shoots: {
    order: 'shoot_date ASC NULLS LAST',
    cols: { listing_id: 'int', shoot_date: 'date', shoot_time: 'text', place: 'text', who: 'text', status: 'text' },
  },
  market_prices: {
    order: 'report_date DESC NULLS LAST, class ASC',
    cols: { class: 'text!', weight: 'text', barn: 'text', price_range: 'text', report_date: 'date', url: 'text' },
  },
};

export const TABLES = T;

export function tableSpec(name) {
  return Object.prototype.hasOwnProperty.call(T, name) ? T[name] : null;
}

function coerce(type, v) {
  const base = type.replace('!', '');
  if (v === undefined) return undefined;
  if (v === '' || v === null) return null;
  switch (base) {
    case 'int': { const n = parseInt(String(v).replace(/[,\s]/g, ''), 10); return Number.isFinite(n) ? n : null; }
    case 'num': { const n = parseFloat(String(v).replace(/[$,\s]/g, '')); return Number.isFinite(n) ? n : null; }
    case 'bool': return v === true || v === 'true' || v === 1 || v === 'on';
    case 'date': { const s = String(v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null; }
    case 'json': return JSON.stringify(v);
    default: return String(v).slice(0, 5000);
  }
}

// Turns a request body into safe column/value pairs. Returns { cols, vals, error }.
export function clean(spec, data, { creating }) {
  const cols = [], vals = [];
  for (const [col, type] of Object.entries(spec.cols)) {
    if (!(col in data)) {
      if (creating && type.endsWith('!')) return { error: `${col.replace('_', ' ')} is required.` };
      continue;
    }
    const v = coerce(type, data[col]);
    if (type.endsWith('!') && (v === null || v === '')) return { error: `${col.replace('_', ' ')} is required.` };
    cols.push(col);
    vals.push(v);
  }
  return { cols, vals };
}
