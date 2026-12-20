// Once a day (the first time anyone opens the manager), put the right people on Clay's call list.
import { query, getSetting, setSetting } from './db';
import { texasNow } from './morning';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const list = (v) => String(v || '').split(',').map((x) => x.trim()).filter(Boolean);
const addDays = (day, n) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const pretty = (day) => new Date(`${String(day).slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

// The month starting within the next 3 weeks, as { key: '2027-03', name: 'Mar' }, or null.
function monthAhead(today) {
  const soon = addDays(today, 21);
  if (soon.slice(0, 7) === today.slice(0, 7)) return null;
  const m = Number(soon.slice(5, 7)) - 1;
  return { key: soon.slice(0, 7), name: MONTHS[m] };
}

async function addTask(t, today) {
  await query(
    `INSERT INTO tasks (person, phone, reason, kind, due, done, buyer_id, listing_id, seller_id) VALUES ($1,$2,$3,$4,$5,false,$6,$7,$8)`,
    [t.person, t.phone || null, t.reason.slice(0, 300), t.kind, today, t.buyer_id || null, t.listing_id || null, t.seller_id || null]
  );
}

export async function runDaily({ force = false } = {}) {
  const { day: today } = texasNow();
  const last = await getSetting('daily_last');
  if (!force && last === today) return { ok: true, skipped: true, added: 0 };
  await setSetting('daily_last', today); // claim today first so two people opening at once don't double up

  const open = (await query('SELECT buyer_id, seller_id FROM tasks WHERE NOT done')).rows;
  const busyBuyer = new Set(open.filter((t) => t.buyer_id).map((t) => t.buyer_id));
  const busySeller = new Set(open.filter((t) => t.seller_id).map((t) => t.seller_id));
  const ahead = monthAhead(today);
  let added = 0;
  const add = async (t) => { await addTask(t, today); added++; if (t.buyer_id) busyBuyer.add(t.buyer_id); if (t.seller_id) busySeller.add(t.seller_id); };

  const buyers = (await query('SELECT * FROM buyers')).rows;
  for (const b of buyers) {
    // 1. Back from a pause.
    if (b.status === 'Paused' && b.paused_until && String(b.paused_until).slice(0, 10) <= today) {
      await query(`UPDATE buyers SET status = 'Active', paused_until = NULL, updated_at = now() WHERE id = $1`, [b.id]);
      b.status = 'Active';
      if (!busyBuyer.has(b.id)) await add({ person: b.name, phone: b.phone, kind: 'Follow-up', reason: 'Back from a pause. See what they need now.', buyer_id: b.id });
      continue;
    }
    if (b.status !== 'Active' || busyBuyer.has(b.id)) continue;
    // 2. Seasonal buyer: their month starts within 3 weeks.
    if (b.buyer_type === 'Seasonal' && ahead && list(b.months).includes(ahead.name) && b.reminded !== ahead.key) {
      await add({ person: b.name, phone: b.phone, kind: 'Follow-up', reason: `Usually buys in ${ahead.name}. Line up cattle for them.`, buyer_id: b.id });
      await query('UPDATE buyers SET reminded = $2 WHERE id = $1', [b.id, ahead.key]);
      continue;
    }
    // 3. Needed cattle by a date that has passed.
    if (b.need_by === 'By a date' && b.need_date && String(b.need_date).slice(0, 10) < today && b.reminded !== `need:${String(b.need_date).slice(0, 10)}`) {
      await add({ person: b.name, phone: b.phone, kind: 'Follow-up', reason: `Needed cattle by ${pretty(b.need_date)}. Still looking?`, buyer_id: b.id });
      await query('UPDATE buyers SET reminded = $2 WHERE id = $1', [b.id, `need:${String(b.need_date).slice(0, 10)}`]);
      continue;
    }
    // 4. Good buyers nobody has talked to in 60 days.
    if (b.buyer_type === 'Repeat' || b.buyer_type === 'Seasonal' || Number(b.rating) >= 2) {
      const lastTalk = new Date(b.last_contact || b.created_at).toISOString().slice(0, 10);
      if (lastTalk <= addDays(today, -60)) await add({ person: b.name, phone: b.phone, kind: 'Follow-up', reason: 'Haven’t talked in 2+ months. Check in.', buyer_id: b.id });
    }
  }

  // 5. A week after delivery: how'd the cattle do?
  const delivered = (await query(
    `SELECT l.id, l.pickup_date, d.buyer_id, d.title, b.name, b.phone FROM loads l
     JOIN deals d ON d.id = l.deal_id LEFT JOIN buyers b ON b.id = d.buyer_id
     WHERE l.status = 'Delivered' AND NOT l.followup_done AND l.pickup_date IS NOT NULL AND l.pickup_date <= $1::date`, [addDays(today, -7)])).rows;
  for (const l of delivered) {
    if (l.buyer_id && l.name) await add({ person: l.name, phone: l.phone, kind: 'Follow-up', reason: `How'd the cattle do (${l.title})? Ask if they know anyone looking: $50 a head.`, buyer_id: l.buyer_id });
    await query('UPDATE loads SET followup_done = true WHERE id = $1', [l.id]);
  }

  // 6. Holds that ran out: release the cattle and call the next interested buyer.
  const holds = (await query(
    `SELECT l.*, b.name AS holder FROM listings l LEFT JOIN buyers b ON b.id = l.hold_buyer_id
     WHERE l.hold_until IS NOT NULL AND l.hold_until < $1::date`, [today])).rows;
  for (const l of holds) {
    const dealOpen = (await query(`SELECT 1 FROM deals WHERE listing_id = $1 AND stage <> 'Offer' LIMIT 1`, [l.id])).rows.length;
    await query(
      `UPDATE listings SET hold_buyer_id = NULL, hold_until = NULL, status = CASE WHEN status = 'Pending' AND $2 THEN 'Available' ELSE status END, updated_at = now() WHERE id = $1`,
      [l.id, !dealOpen]
    );
    if (dealOpen) continue;
    const next = (await query(
      `SELECT b.id, b.name, b.phone FROM sends s JOIN buyers b ON b.id = s.buyer_id
       WHERE s.listing_id = $1 AND s.interest IN ('Interested', 'Wants a price') AND b.id IS DISTINCT FROM $2 AND b.status = 'Active'
       ORDER BY CASE s.interest WHEN 'Interested' THEN 0 ELSE 1 END, s.updated_at DESC LIMIT 1`, [l.id, l.hold_buyer_id])).rows[0];
    if (next) await add({ person: next.name, phone: next.phone, kind: 'Match', reason: `${l.name} is open again${l.holder ? ` (${l.holder}'s hold ran out)` : ''}. They were interested.`, buyer_id: next.id, listing_id: l.id });
  }

  // 7. Seasonal sellers: their selling month starts within 3 weeks.
  if (ahead) {
    const sellers = (await query('SELECT * FROM sellers')).rows;
    for (const s of sellers) {
      if (!list(s.sell_months).includes(ahead.name) || s.reminded === ahead.key || busySeller.has(s.id)) continue;
      await add({ person: s.name, phone: s.phone, kind: 'Seller', reason: `Usually sells in ${ahead.name}. Call to line up their cattle.`, seller_id: s.id });
      await query('UPDATE sellers SET reminded = $2 WHERE id = $1', [s.id, ahead.key]);
    }
  }

  return { ok: true, added };
}
