import { query } from '@/lib/db';
import { json, fail, dbError } from '@/lib/api';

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

    if (b.form === 'refer') {
      const buyer = cut(b.buyer_name, 120);
      if (!buyer) return fail("Please add the buyer's name.");
      const contact = [name, phone, cut(b.email, 160)].filter(Boolean).join(', ');
      await query(
        `INSERT INTO leads (name, phone, email, source, referrer, referrer_phone, wants, from_website) VALUES ($1,$2,$3,'Referral',$4,$5,$6,true)`,
        [buyer, cut(b.buyer_phone, 40), '', name, phone || null, `${cut(b.message, 1500)}${b.message ? ' ' : ''}(Sent by ${contact})`.trim()]
      );
      return json({ ok: true });
    }

    if (looking === 'Sell cattle' || b.form === 'sell') {
      const head = parseInt(cut(b.head, 10), 10);
      await query(
        `INSERT INTO submissions (name, phone, email, kind, head, weight, location, notes) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [name, phone, cut(b.email, 160), cut(b.kind, 60), Number.isFinite(head) ? head : null, cut(b.weight, 40), cut(b.location, 120), cut(b.message || b.notes, 2000)]
      );
    } else {
      const referrer = cut(b.referred_by, 120) || 'None';
      const kind = cut(b.want_kind, 60);
      const head = parseInt(cut(b.want_head, 10), 10);
      const town = cut(b.town, 120);
      const summary = [kind && kind !== 'Not sure yet' ? kind : '', Number.isFinite(head) && head > 0 ? `${head} head` : '', town ? `near ${town}` : ''].filter(Boolean).join(', ');
      const wants = [looking === 'Send a buyer' ? 'Sending a buyer.' : '', summary ? `${summary}.` : '', cut(b.message, 2000)].filter(Boolean).join(' ');
      await query(
        `INSERT INTO leads (name, phone, email, source, referrer, wants, categories, head, town, from_website) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,true)`,
        [name, phone, cut(b.email, 160), /referral|friend/i.test(cut(b.source, 60)) ? 'Referral' : cut(b.source, 60) || 'Website', referrer, wants, KINDS[kind] || null, Number.isFinite(head) && head > 0 ? head : null, town || null]
      );
    }
    return json({ ok: true });
  } catch (e) {
    return dbError(e);
  }
}
