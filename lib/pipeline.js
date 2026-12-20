// Keeps the pipeline board complete: every seller lead and every listing has a card.
// A seller's lead card picks up their listing when it's posted in HerdYard.
import { query } from './db';

export async function syncPipeline() {
  // Seller leads (not passed) get a card at "Lead".
  await query(`INSERT INTO pipeline (lead_id, seller_id, stage)
    SELECT l.id, l.seller_id, CASE WHEN l.status IN ('Called', 'Won') THEN 'contacted' ELSE 'lead' END
    FROM leads l WHERE l.kind = 'Seller' AND l.status <> 'Lost' AND NOT EXISTS (SELECT 1 FROM pipeline p WHERE p.lead_id = l.id)
    ON CONFLICT DO NOTHING`);
  // A lead that became a seller: the card knows the seller.
  await query(`UPDATE pipeline p SET seller_id = l.seller_id, updated_at = now() FROM leads l
    WHERE p.lead_id = l.id AND p.seller_id IS NULL AND l.seller_id IS NOT NULL`);
  // Listings with a seller attach to that seller's open card (one without a listing yet).
  const loose = (await query(`SELECT l.id, l.seller_id FROM listings l
    WHERE l.seller_id IS NOT NULL AND NOT coalesce(l.hy_history, false) AND NOT coalesce(l.hy_removed, false)
      AND NOT EXISTS (SELECT 1 FROM pipeline p WHERE p.listing_id = l.id) ORDER BY l.created_at`)).rows;
  for (const l of loose) {
    await query(`UPDATE pipeline SET listing_id = $1, stage = CASE WHEN stage IN ('lead', 'contacted', 'agreement', 'photos') THEN 'listed' ELSE stage END, updated_at = now()
      WHERE id = (SELECT id FROM pipeline WHERE seller_id = $2 AND listing_id IS NULL ORDER BY created_at LIMIT 1)`, [l.id, l.seller_id]);
  }
  // Every other current listing gets its own card at "Cattle listed".
  await query(`INSERT INTO pipeline (listing_id, seller_id, stage)
    SELECT l.id, l.seller_id, 'listed' FROM listings l
    WHERE NOT coalesce(l.hy_history, false) AND NOT coalesce(l.hy_removed, false)
      AND NOT EXISTS (SELECT 1 FROM pipeline p WHERE p.listing_id = l.id)
    ON CONFLICT DO NOTHING`);
  // A card's seller fills in the listing's seller (Who's involved), and the other way round.
  await query(`UPDATE listings l SET seller_id = p.seller_id, updated_at = now() FROM pipeline p
    WHERE p.listing_id = l.id AND l.seller_id IS NULL AND p.seller_id IS NOT NULL`);
  await query(`UPDATE pipeline p SET seller_id = l.seller_id, updated_at = now() FROM listings l
    WHERE p.listing_id = l.id AND p.seller_id IS NULL AND l.seller_id IS NOT NULL`);
}
