// Keeps each buyer's "last talked to" current, so nobody goes cold without Clay noticing.
import { query } from './db';

export async function touchBuyer(table, row) {
  if (!row) return;
  let buyerId = null;
  if (table === 'tasks' && row.done && row.buyer_id) buyerId = row.buyer_id;
  else if ((table === 'buyer_notes' || table === 'sends' || table === 'deals') && row.buyer_id) buyerId = row.buyer_id;
  else if (table === 'leads' && row.buyer_id && ['Called', 'Won'].includes(row.status)) buyerId = row.buyer_id;
  if (!buyerId) return;
  await query('UPDATE buyers SET last_contact = now(), updated_at = now() WHERE id = $1', [buyerId]).catch(() => {});
  // A deal means they've been talked to: close out any of their leads still marked New.
  if (table === 'deals') await query(`UPDATE leads SET status = 'Won', updated_at = now() WHERE buyer_id = $1 AND status = 'New'`, [buyerId]).catch(() => {});
}

const NO_REFERRER = new Set(['', 'none', 'no', 'n/a']);

// Deals that name a referrer get a referral record, so the finder's fee is tracked on its own.
export async function syncDealReferral(table, row) {
  if (!row) return;
  if (table === 'leads') return syncLead(row);
  if (table === 'deals') await syncSellerReferral(row);
  if (table === 'deals') {
    const name = String(row.referrer || '').trim();
    const existing = (await query('SELECT * FROM referrals WHERE deal_id = $1', [row.id])).rows[0];
    if (NO_REFERRER.has(name.toLowerCase())) {
      if (existing && existing.status !== 'Paid') await query('DELETE FROM referrals WHERE id = $1', [existing.id]);
      return;
    }
    let ref = (await query('SELECT id FROM referrers WHERE lower(name) = lower($1)', [name])).rows[0];
    if (!ref) {
      const lead = (await query(`SELECT referrer_phone FROM leads WHERE lower(trim(referrer)) = lower($1) AND referrer_phone IS NOT NULL LIMIT 1`, [name])).rows[0];
      ref = (await query('INSERT INTO referrers (name, phone) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING id', [name, lead?.referrer_phone || null])).rows[0]
        || (await query('SELECT id FROM referrers WHERE lower(name) = lower($1)', [name])).rows[0];
    }
    const status = row.referral_paid ? 'Paid' : row.stage === 'Paid' ? 'To pay' : 'Waiting on sale';
    if (!existing) {
      // A referral already waiting for this buyer (from the website form) gets this deal, instead of a second one.
      const open = (await query(
        `SELECT * FROM referrals WHERE deal_id IS NULL AND referrer_id = $1 AND status <> 'Paid' AND seller_id IS NULL
           AND (buyer_id = $2 OR buyer_id IS NULL OR listing_id = $3)
         ORDER BY (listing_id = $3) DESC NULLS LAST, (buyer_id = $2) DESC NULLS LAST, created_at LIMIT 1`,
        [ref.id, row.buyer_id, row.listing_id])).rows[0];
      if (open) {
        await query(`UPDATE referrals SET deal_id = $2, buyer_id = $3, listing_id = $4, head = $5, status = $6,
            paid_on = CASE WHEN $6 = 'Paid' THEN CURRENT_DATE ELSE NULL END, updated_at = now() WHERE id = $1`,
          [open.id, row.id, row.buyer_id, row.listing_id, row.head, status]);
        await dropPlaceholders(ref.id, row.buyer_id, open.id);
        return;
      }
    }
    if (existing) {
      await query(
        `UPDATE referrals SET referrer_id = $2, buyer_id = $3, listing_id = $4, head = $5,
           status = CASE WHEN status = 'Paid' AND NOT $7 THEN status ELSE $6 END,
           paid_on = CASE WHEN $6 = 'Paid' THEN COALESCE(paid_on, CURRENT_DATE) ELSE paid_on END, updated_at = now()
         WHERE id = $1`,
        [existing.id, ref.id, row.buyer_id, row.listing_id, row.head, status, row.referral_paid === false && existing.status === 'Paid' ? true : false]
      );
      await dropPlaceholders(ref.id, row.buyer_id, existing.id);
    } else {
      await dropPlaceholders(ref.id, row.buyer_id, null);
      await query(
        `INSERT INTO referrals (referrer_id, buyer_id, listing_id, deal_id, head, status, paid_on) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING`,
        [ref.id, row.buyer_id, row.listing_id, row.id, row.head, status, status === 'Paid' ? new Date().toISOString().slice(0, 10) : null]
      );
    }
  }
  if (table === 'referrals' && row.deal_id) {
    await query('UPDATE deals SET referral_paid = $2, updated_at = now() WHERE id = $1', [row.deal_id, row.status === 'Paid']);
  }
}

// A referral made from a website form ("Hank needs pairs") has no listing yet. Once a sale to that
// buyer carries the referral, the placeholder isn't needed anymore.
async function dropPlaceholders(referrerId, buyerId, keepId) {
  if (!buyerId) return;
  await query(
    `DELETE FROM referrals WHERE referrer_id = $1 AND buyer_id = $2 AND seller_id IS NULL AND deal_id IS NULL AND listing_id IS NULL AND status <> 'Paid' AND id IS DISTINCT FROM $3`,
    [referrerId, buyerId, keepId]
  );
}

// A lead became a client: their referral follows them, and a buyer keeps who referred them.
async function syncLead(l) {
  if (l.buyer_id) {
    await query(`UPDATE referrals SET buyer_id = $2, updated_at = now() WHERE lead_id = $1 AND buyer_id IS NULL`, [l.id, l.buyer_id]);
    if (l.referrer && !NO_REFERRER.has(String(l.referrer).trim().toLowerCase())) {
      await query(`UPDATE buyers SET referrer = $2, updated_at = now() WHERE id = $1 AND (referrer IS NULL OR lower(referrer) IN ('', 'none'))`, [l.buyer_id, l.referrer]);
    }
  }
  if (l.seller_id) await query(`UPDATE referrals SET seller_id = $2, updated_at = now() WHERE lead_id = $1 AND seller_id IS NULL`, [l.id, l.seller_id]);
}

// Someone sent Clay a seller: when that seller's cattle sell, the referral attaches to the sale
// (head sold, and "To pay" once the buyer pays). One finder's fee per referral.
async function syncSellerReferral(d) {
  if (!d.listing_id) return;
  const l = (await query('SELECT seller_id FROM listings WHERE id = $1', [d.listing_id])).rows[0];
  if (!l?.seller_id) return;
  const r = (await query(
    `SELECT * FROM referrals WHERE seller_id = $1 AND status <> 'Paid' AND deal_id IS NULL AND (listing_id = $2 OR listing_id IS NULL)
     ORDER BY (listing_id = $2) DESC NULLS LAST, created_at LIMIT 1`, [l.seller_id, d.listing_id])).rows[0];
  if (!r) return;
  const status = d.stage === 'Paid' ? 'To pay' : 'Waiting on sale';
  await query(`UPDATE referrals SET listing_id = $2, head = COALESCE($3, head), status = $4, updated_at = now() WHERE id = $1`, [r.id, d.listing_id, d.head, status]);
}
