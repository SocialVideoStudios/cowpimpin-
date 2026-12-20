import { query } from '@/lib/db';
import { json, fail, dbError } from '@/lib/api';
import { upsertBuyer, upsertSeller, upsertReferrer, openReferral, isNobody } from '@/lib/people';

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
// Buyers and referrals become leads; sellers become seller submissions.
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

    // "Send a buyer Clay's way": the sender goes into Referrals, the buyer into Buyers,
    // and a referral waiting on the sale ties them together for the finder's fee.
    if (b.form === 'refer') {
      const buyerName = cut(b.buyer_name, 120);
      if (!buyerName) return fail("Please add the buyer's name.");
      const buyerPhone = cut(b.buyer_phone, 40);
      const note = cut(b.message, 1500);
      const ref = await upsertReferrer({ name, phone, email });
      const buyer = await upsertBuyer({ name: buyerName, phone: buyerPhone, source: 'Referral', referrer: name, wants: note });
      await query(
        `INSERT INTO leads (name, phone, email, source, referrer, referrer_phone, wants, from_website, buyer_id) VALUES ($1,$2,$3,'Referral',$4,$5,$6,true,$7)`,
        [buyerName, buyerPhone, '', name, phone || null, `${note}${note ? ' ' : ''}(Sent by ${[name, phone, email].filter(Boolean).join(', ')})`.trim(), buyer.id]
      );
      await openReferral({ referrerId: ref?.id, buyerId: buyer.id, notes: note || null });
      return json({ ok: true });
    }

    // Seller form: the seller goes straight into Sellers; the entry stays as "new" until Clay calls.
    if (looking === 'Sell cattle' || b.form === 'sell') {
      const head = parseInt(cut(b.head, 10), 10);
      const seller = await upsertSeller({ name, phone, email, town: cut(b.location, 120) });
      await query(
        `INSERT INTO submissions (name, phone, email, kind, head, weight, location, notes, seller_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [name, phone, email, cut(b.kind, 60), Number.isFinite(head) ? head : null, cut(b.weight, 40), cut(b.location, 120), cut(b.message || b.notes, 2000), seller.id]
      );
      return json({ ok: true });
    }

    // Contact form "Send a buyer": the sender is a referrer; Clay calls them for the buyer's details.
    if (looking === 'Send a buyer') {
      const ref = await upsertReferrer({ name, phone, email });
      const note = cut(b.message, 1500);
      await openReferral({ referrerId: ref?.id, buyerId: null, notes: note || 'Sent a buyer from the website. Call for details.' });
      await query(
        `INSERT INTO tasks (person, phone, reason, kind, due, done) VALUES ($1,$2,$3,'Follow-up',CURRENT_DATE,false)`,
        [name, phone || null, `Sending Clay a buyer${note ? `: ${note}` : ''}`.slice(0, 300)]
      );
      return json({ ok: true });
    }

    // Buying: the person goes straight into Buyers with their wish list, and onto the call list as a new lead.
    const referrer = cut(b.referred_by, 120) || 'None';
    const kind = cut(b.want_kind, 60);
    const head = parseInt(cut(b.want_head, 10), 10);
    const hasHead = Number.isFinite(head) && head > 0;
    const town = cut(b.town, 120);
    const source = /referral|friend/i.test(cut(b.source, 60)) ? 'Referral' : cut(b.source, 60) || 'Website';
    const summary = [kind && kind !== 'Not sure yet' ? kind : '', hasHead ? `${head} head` : '', town ? `near ${town}` : ''].filter(Boolean).join(', ');
    const wants = [summary ? `${summary}.` : '', cut(b.message, 2000)].filter(Boolean).join(' ');
    const buyer = await upsertBuyer({
      name, phone, email, town, source, referrer, wants, categories: KINDS[kind] || null,
      head_min: hasHead ? Math.max(1, Math.round(head * 0.75)) : null, head_max: hasHead ? Math.round(head * 1.25) : null,
    });
    await query(
      `INSERT INTO leads (name, phone, email, source, referrer, wants, categories, head, town, from_website, buyer_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,true,$10)`,
      [name, phone, email, source, referrer, wants, KINDS[kind] || null, hasHead ? head : null, town || null, buyer.id]
    );
    // "Who sent you?" -> that person is a referrer with a referral waiting on the sale.
    if (!isNobody(referrer)) {
      const ref = await upsertReferrer({ name: referrer });
      await openReferral({ referrerId: ref?.id, buyerId: buyer.id });
    }
    return json({ ok: true });
  } catch (e) {
    return dbError(e);
  }
}
