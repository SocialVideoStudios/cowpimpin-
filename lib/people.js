// Finds someone already on file (same phone, email or name) or adds them, so website forms
// put people straight into Buyers, Sellers and Referrals without making duplicates.
import { query } from './db';

const digits = (p) => String(p || '').replace(/\D/g, '').slice(-10);
const NO = new Set(['', 'none', 'no', 'n/a', 'nobody']);
export const isNobody = (name) => NO.has(String(name || '').trim().toLowerCase());

export async function findBy(table, { name, phone, email }) {
  const ph = digits(phone);
  if (ph.length === 10) {
    const r = (await query(`SELECT * FROM ${table} WHERE right(regexp_replace(coalesce(phone, ''), '\\D', '', 'g'), 10) = $1 LIMIT 1`, [ph])).rows[0];
    if (r) return r;
  }
  if (email) {
    const r = (await query(`SELECT * FROM ${table} WHERE lower(trim(email)) = lower(trim($1)) LIMIT 1`, [email])).rows[0];
    if (r) return r;
  }
  if (name) {
    const r = (await query(`SELECT * FROM ${table} WHERE lower(trim(name)) = lower(trim($1)) LIMIT 1`, [name])).rows[0];
    if (r) return r;
  }
  return null;
}

// Buyers: fills in blanks on an existing buyer, never overwrites what the team typed.
export async function upsertBuyer(p) {
  const found = await findBy('buyers', p);
  if (found) {
    await query(
      `UPDATE buyers SET phone = COALESCE(phone, $2), email = COALESCE(email, $3), town = COALESCE(town, $4),
         categories = COALESCE(categories, $5), head_min = COALESCE(head_min, $6), head_max = COALESCE(head_max, $7),
         referrer = CASE WHEN referrer IS NULL OR lower(referrer) IN ('', 'none') THEN COALESCE($8, referrer) ELSE referrer END,
         status = CASE WHEN status = 'Done' THEN 'Active' ELSE status END, updated_at = now()
       WHERE id = $1`,
      [found.id, p.phone || null, p.email || null, p.town || null, p.categories || null, p.head_min ?? null, p.head_max ?? null, isNobody(p.referrer) ? null : p.referrer]
    );
    return { ...found, isNew: false };
  }
  const r = (await query(
    `INSERT INTO buyers (name, phone, email, town, source, referrer, looking_for, categories, head_min, head_max, status, pays)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'Active','New') RETURNING *`,
    [p.name, p.phone || null, p.email || null, p.town || null, p.source || 'Website', isNobody(p.referrer) ? 'None' : p.referrer, p.wants || null, p.categories || null, p.head_min ?? null, p.head_max ?? null]
  )).rows[0];
  return { ...r, isNew: true };
}

export async function upsertSeller(p) {
  const found = await findBy('sellers', p);
  if (found) {
    await query(`UPDATE sellers SET phone = COALESCE(phone, $2), email = COALESCE(email, $3), town = COALESCE(town, $4), updated_at = now() WHERE id = $1`,
      [found.id, p.phone || null, p.email || null, p.town || null]);
    return { ...found, isNew: false };
  }
  const r = (await query(`INSERT INTO sellers (name, phone, email, town, notes) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [p.name, p.phone || null, p.email || null, p.town || null, p.notes || null])).rows[0];
  return { ...r, isNew: true };
}

export async function upsertReferrer(p) {
  if (isNobody(p.name)) return null;
  const found = await findBy('referrers', p);
  if (found) {
    await query(`UPDATE referrers SET phone = COALESCE(phone, $2), email = COALESCE(email, $3), updated_at = now() WHERE id = $1`, [found.id, p.phone || null, p.email || null]);
    return found;
  }
  return (await query(`INSERT INTO referrers (name, phone, email) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING *`, [p.name, p.phone || null, p.email || null])).rows[0]
    || (await query(`SELECT * FROM referrers WHERE lower(name) = lower($1)`, [p.name])).rows[0];
}

// A referral waiting on the sale, tied to the lead (and to the client once they are one).
// Skips it if this referrer already has an open one for the same lead or client.
export async function openReferral({ referrerId, leadId, buyerId, sellerId, notes }) {
  if (!referrerId) return null;
  const have = (await query(
    `SELECT id FROM referrals WHERE referrer_id = $1 AND status <> 'Paid'
       AND (($2::int IS NOT NULL AND lead_id = $2) OR ($3::int IS NOT NULL AND buyer_id = $3) OR ($4::int IS NOT NULL AND seller_id = $4)) LIMIT 1`,
    [referrerId, leadId || null, buyerId || null, sellerId || null])).rows[0];
  if (have) return have;
  return (await query(`INSERT INTO referrals (referrer_id, lead_id, buyer_id, seller_id, status, notes) VALUES ($1,$2,$3,$4,'Waiting on sale',$5) RETURNING id`,
    [referrerId, leadId || null, buyerId || null, sellerId || null, notes || null])).rows[0];
}
