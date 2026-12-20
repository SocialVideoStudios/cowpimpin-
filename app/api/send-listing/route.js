import { query } from '@/lib/db';
import { adminRoute, json, fail, body } from '@/lib/api';
import { sendSms, twilioStatus } from '@/lib/morning';

export const dynamic = 'force-dynamic';

const first = (name) => String(name || '').trim().split(/\s+/)[0] || 'there';

// Is texting from Clay's Twilio number available?
export const GET = adminRoute(async () => json({ texting: (await twilioStatus()).connected }));

// Send a listing to buyers. channel "Text" sends through Twilio one buyer at a time.
// log_only just records that it went out some other way (email, or Clay's own phone).
export const POST = adminRoute(async (req, { user }) => {
  const b = await body(req);
  const listingId = parseInt(b.listing_id, 10);
  const ids = [...new Set((Array.isArray(b.buyer_ids) ? b.buyer_ids : []).map((x) => parseInt(x, 10)).filter(Boolean))].slice(0, 200);
  if (!listingId || !ids.length) return fail('Pick at least one buyer.');
  const channel = ['Text', 'Email'].includes(b.channel) ? b.channel : 'Text';
  const buyers = (await query('SELECT id, name, phone, no_texts, is_demo FROM buyers WHERE id = ANY($1)', [ids])).rows;

  const record = async (buyerId) => {
    await query(
      `INSERT INTO sends (listing_id, buyer_id, channel, by_name) VALUES ($1, $2, $3, $4)
       ON CONFLICT (listing_id, buyer_id) DO UPDATE SET sent_at = now(), channel = EXCLUDED.channel, by_name = EXCLUDED.by_name, updated_at = now()`,
      [listingId, buyerId, channel, user.name]
    );
    await query('UPDATE buyers SET last_contact = now() WHERE id = $1', [buyerId]);
  };

  if (b.log_only) {
    for (const x of buyers) await record(x.id);
    return json({ ok: true, sent: buyers.length, failed: 0 });
  }

  const message = String(b.message || '').trim().slice(0, 1200);
  if (!message) return fail('Write the message first.');
  let sent = 0; let failed = 0; const problems = [];
  for (const x of buyers) {
    if (x.is_demo) { await record(x.id); sent++; continue; } // example buyer: logged, never texted
    if (!x.phone || x.no_texts) { failed++; continue; }
    try {
      await sendSms(x.phone, `${message.replace(/\{first\}/g, first(x.name))}\n\nReply STOP to opt out.`);
      await record(x.id); sent++;
    } catch (e) {
      failed++;
      if (e.code === 21610) await query('UPDATE buyers SET no_texts = true WHERE id = $1', [x.id]); // they replied STOP before
      problems.push(`${x.name}: ${e.message}`);
      if (!sent && /isn.t connected|Couldn.t reach Twilio|Authenticate/i.test(e.message)) return fail(e.message);
    }
  }
  return json({ ok: true, sent, failed, problems: problems.slice(0, 5) });
});
