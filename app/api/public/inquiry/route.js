import { query } from '@/lib/db';
import { json, fail, dbError } from '@/lib/api';
import { findBy, upsertReferrer, openReferral, isNobody } from '@/lib/people';
import { syncPipeline } from '@/lib/pipeline';

export const dynamic = 'force-dynamic';

const hits = globalThis.__cpHits || (globalThis.__cpHits = new Map());
const cut = (v, n = 300) => String(v ?? '').trim().slice(0, n);

// "What kind of cattle?" on the website, mapped to the admin's wish-list categories.
const KINDS = {
  'Bred cows or heifers': 'Bred females, Bred heifers',
  'Pairs': 'Pairs',
  'Replacement heifers': 'Replacement heifers',
  'Bulls': 'Herd sire',
  'Feeder or stocker calves': 'Feeder, Stocker',
  'Registered or seed stock': 'Registered, Seed stock',
};

// Public forms on the website: "Contact Clay" and "Got cattle to sell?".
// Every form makes a lead (buyer or seller); referrers go into Referrals with the fee waiting.
export async function POST(req) {
  try {
    const type = req.headers.get('content-type') || '';
    let b = {};
    if (type.includes('application/json')) b = await req.json().catch(() => ({}));
    else { const f = await req.formData(); b = Object.fromEntries(f.entries()); }
    if (cut(b.hp)) return json({ ok: true }); // spam trap
    const ip = (req.headers.get('x-forwarded-for') || 'x').split(',')[0].trim();
    const now = Date.now();
    const list = (hits.get(ip) || []).filter((t) => now - t < 10 * 60e3);
    if (list.length >= 6) return fail('Too many messages. Please call or text Clay at (979) 541-6703.', 429);
    hits.set(ip, [...list, now]);

    const name = cut(b.name, 120);
    const phone = cut(b.phone, 40);
    if (!name || (!phone && !cut(b.email))) return fail('Please add your name and a phone number or email.');
    const looking = cut(b.looking_to, 40);

    const email = cut(b.email, 160);

    // Everything from the website is a lead first. Clay calls, then makes them a client
    // (a buyer or a seller). Anyone who sent them is a referrer with a fee waiting on the sale.
    async function addLead(l) {
      const table = l.kind === 'Seller' ? 'sellers' : 'buyers';
      const known = await findBy(table, l); // already a client? keep them linked
      const row = (await query(
        `INSERT INTO leads (kind, name, phone, email, source, referrer, referrer_phone, wants, categories, head, town, weight, from_website, buyer_id, seller_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,true,$13,$14) RETURNING id`,
        [l.kind, l.name, l.phone || null, l.email || null, l.source || 'Website', isNobody(l.referrer) ? 'None' : l.referrer, l.referrer_phone || null,
          l.wants || null, l.categories || null, l.head ?? null, l.town || null, l.weight || null,
          l.kind === 'Buyer' ? known?.id ?? null : null, l.kind === 'Seller' ? known?.id ?? null : null]
      )).rows[0];
      if (!isNobody(l.referrer)) {
        const ref = await upsertReferrer({ name: l.referrer, phone: l.referrer_phone, email: l.referrer_email });
        await openReferral({ referrerId: ref?.id, leadId: row.id, buyerId: l.kind === 'Buyer' ? known?.id : null, sellerId: l.kind === 'Seller' ? known?.id : null, notes: l.refNote || null });
      }
      if (l.kind === 'Seller') await syncPipeline().catch(() => {});
      return row;
    }
    const num = (v) => { const n = parseInt(cut(v, 10), 10); return Number.isFinite(n) && n > 0 ? n : null; };

    // "Send a buyer Clay's way" (finder's fee form): the buyer is the lead, the sender is the referrer.
    if (b.form === 'refer') {
      const buyerName = cut(b.buyer_name, 120);
      if (!buyerName) return fail("Please add the buyer's name.");
      const note = cut(b.message, 1500);
      await addLead({ kind: 'Buyer', name: buyerName, phone: cut(b.buyer_phone, 40), source: 'Referral', referrer: name, referrer_phone: phone, referrer_email: email, wants: note, refNote: note });
      return json({ ok: true });
    }

    // Seller form: a seller lead with what they have.
    if (looking === 'Sell cattle' || b.form === 'sell') {
      const head = num(b.head);
      const kind = cut(b.kind, 60);
      await addLead({
        kind: 'Seller', name, phone, email, source: 'Website', referrer: cut(b.referred_by, 120) || 'None', referrer_phone: cut(b.referred_by_phone, 40), referrer_email: cut(b.referred_by_email, 160),
        head, town: cut(b.location, 120), weight: cut(b.weight, 40),
        wants: [kind, cut(b.message || b.notes, 2000)].filter(Boolean).join('. '),
      });
      return json({ ok: true });
    }

    // Contact form "Send a buyer": we only know the sender, so the lead is "Buyer from <sender>" until Clay calls.
    if (looking === 'Send a buyer') {
      const note = cut(b.message, 1500);
      await addLead({ kind: 'Buyer', name: `Buyer from ${name}`, source: 'Referral', referrer: name, referrer_phone: phone, referrer_email: email,
        wants: `${note ? `${note} ` : ''}Call ${name}${phone ? ` (${phone})` : ''} for the buyer's details.`, refNote: note });
      return json({ ok: true });
    }

    // Buying: a buyer lead with their wish list.
    const kind = cut(b.want_kind, 60);
    const head = num(b.want_head);
    const town = cut(b.town, 120);
    const source = /referral|friend/i.test(cut(b.source, 60)) ? 'Referral' : cut(b.source, 60) || 'Website';
    const summary = [kind && kind !== 'Not sure yet' ? kind : '', head ? `${head} head` : '', town ? `near ${town}` : ''].filter(Boolean).join(', ');
    await addLead({
      kind: 'Buyer', name, phone, email, town, source, referrer: cut(b.referred_by, 120) || 'None', referrer_phone: cut(b.referred_by_phone, 40), referrer_email: cut(b.referred_by_email, 160),
      wants: [summary ? `${summary}.` : '', cut(b.message, 2000)].filter(Boolean).join(' '), categories: KINDS[kind] || null, head,
    });
    return json({ ok: true });
  } catch (e) {
    return dbError(e);
  }
}
