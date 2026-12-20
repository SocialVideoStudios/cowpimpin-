// Keeps each buyer's "last talked to" current, so nobody goes cold without Clay noticing.
import { query } from './db';

export async function touchBuyer(table, row) {
  if (!row) return;
  let buyerId = null;
  if (table === 'tasks' && row.done && row.buyer_id) buyerId = row.buyer_id;
  else if ((table === 'buyer_notes' || table === 'sends' || table === 'deals') && row.buyer_id) buyerId = row.buyer_id;
  else if (table === 'leads' && row.buyer_id && row.status && row.status !== 'New') buyerId = row.buyer_id;
  if (!buyerId) return;
  await query('UPDATE buyers SET last_contact = now(), updated_at = now() WHERE id = $1', [buyerId]).catch(() => {});
}
