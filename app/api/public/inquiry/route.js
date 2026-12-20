import { query } from '@/lib/db';
import { json, fail, dbError } from '@/lib/api';

export const dynamic = 'force-dynamic';

const hits = globalThis.__cpHits || (globalThis.__cpHits = new Map());
const cut = (v, n = 300) => String(v ?? '').trim().slice(0, n);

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
        `INSERT INTO leads (name, phone, email, source, referrer, wants, from_website) VALUES ($1,$2,$3,'Referral',$4,$5,true)`,
        [buyer, cut(b.buyer_phone, 40), '', name, `${cut(b.message, 1500)}${b.message ? ' ' : ''}(Sent by ${contact})`.trim()]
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
      const wants = (looking === 'Send a buyer' ? 'Sending a buyer. ' : '') + cut(b.message, 2000);
      await query(
        `INSERT INTO leads (name, phone, email, source, referrer, wants, from_website) VALUES ($1,$2,$3,$4,$5,$6,true)`,
        [name, phone, cut(b.email, 160), cut(b.source, 60) || 'Website', referrer, wants]
      );
    }
    return json({ ok: true });
  } catch (e) {
    return dbError(e);
  }
}
