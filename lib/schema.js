// Every table the admin uses. Add new upgrades as a new entry with the next version number;
// never edit an entry that has already run on a live site.
export const MIGRATIONS = [
  {
    version: 1,
    sql: [
      `CREATE TABLE IF NOT EXISTS users (
        id serial PRIMARY KEY, email text NOT NULL UNIQUE, name text NOT NULL,
        role text NOT NULL DEFAULT 'staff', pass_hash text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(), last_login timestamptz)`,
      `CREATE TABLE IF NOT EXISTS listings (
        id serial PRIMARY KEY, name text NOT NULL, category text, breed text, head int,
        price text, price_unit text, status text NOT NULL DEFAULT 'Available', sold_date date,
        details text, location text, bred_to text, calving text, avg_weight int, age text,
        reg_assoc text, reg_no text, sire text, dam text, epds text, lot text,
        photos int DEFAULT 0, videos int DEFAULT 0, still_posted boolean DEFAULT false,
        herdyard_url text, notes text,
        created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())`,
      `CREATE TABLE IF NOT EXISTS buyers (
        id serial PRIMARY KEY, name text NOT NULL, phone text, email text, town text,
        source text, referrer text, looking_for text, categories text,
        head_min int, head_max int, weight_age text, haul_limit int, miles int, freight text,
        pays text DEFAULT 'New', notes text,
        created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())`,
      `CREATE TABLE IF NOT EXISTS buyer_notes (
        id serial PRIMARY KEY, buyer_id int NOT NULL REFERENCES buyers(id) ON DELETE CASCADE,
        author text, body text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())`,
      `CREATE TABLE IF NOT EXISTS leads (
        id serial PRIMARY KEY, name text NOT NULL, phone text, email text,
        source text NOT NULL DEFAULT 'Other', referrer text NOT NULL DEFAULT 'None', wants text,
        listing_id int REFERENCES listings(id) ON DELETE SET NULL,
        buyer_id int REFERENCES buyers(id) ON DELETE SET NULL,
        status text NOT NULL DEFAULT 'New', from_website boolean DEFAULT false,
        created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())`,
      `CREATE TABLE IF NOT EXISTS tasks (
        id serial PRIMARY KEY, person text NOT NULL, phone text, reason text, kind text DEFAULT 'Follow-up',
        due date, done boolean DEFAULT false,
        buyer_id int REFERENCES buyers(id) ON DELETE CASCADE,
        listing_id int REFERENCES listings(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())`,
      `CREATE TABLE IF NOT EXISTS sellers (
        id serial PRIMARY KEY, name text NOT NULL, phone text, email text, town text, notes text,
        created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())`,
      `CREATE TABLE IF NOT EXISTS submissions (
        id serial PRIMARY KEY, name text NOT NULL, phone text, email text, kind text, head int,
        weight text, location text, notes text, status text NOT NULL DEFAULT 'New',
        listing_id int REFERENCES listings(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())`,
      `CREATE TABLE IF NOT EXISTS purchases (
        id serial PRIMARY KEY, seller_id int REFERENCES sellers(id) ON DELETE SET NULL,
        listing_id int REFERENCES listings(id) ON DELETE SET NULL,
        description text, head int, cost numeric(12,2), bought_on date,
        seller_paid boolean DEFAULT false, paid_on date, due_on date, notes text,
        created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())`,
      `CREATE TABLE IF NOT EXISTS deals (
        id serial PRIMARY KEY, title text NOT NULL,
        listing_id int REFERENCES listings(id) ON DELETE SET NULL,
        buyer_id int REFERENCES buyers(id) ON DELETE SET NULL,
        stage text NOT NULL DEFAULT 'Offer', priced_by text DEFAULT 'Per head',
        price numeric(12,2), head int, pay_weight numeric(10,2), shrink_pct numeric(5,2),
        deposit numeric(12,2), deposit_due date, deposit_paid boolean DEFAULT false,
        commission numeric(12,2), referrer text, referral_paid boolean DEFAULT false,
        referral_paid_on date, referral_check text, closed_on date,
        papers jsonb NOT NULL DEFAULT '[]'::jsonb, notes text,
        created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())`,
      `CREATE TABLE IF NOT EXISTS loads (
        id serial PRIMARY KEY, deal_id int REFERENCES deals(id) ON DELETE CASCADE,
        pickup_date date, pickup_time text, route_from text, route_to text,
        trucker text, trucker_phone text, miles int, freight numeric(12,2), head_loaded int,
        status text NOT NULL DEFAULT 'Scheduled', notes text,
        created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())`,
      `CREATE TABLE IF NOT EXISTS spend (
        id serial PRIMARY KEY, spent_on date NOT NULL DEFAULT CURRENT_DATE, platform text,
        amount numeric(12,2) NOT NULL, note text,
        created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())`,
      `CREATE TABLE IF NOT EXISTS shoots (
        id serial PRIMARY KEY, listing_id int REFERENCES listings(id) ON DELETE CASCADE,
        shoot_date date, shoot_time text, place text, who text DEFAULT 'Anna',
        status text NOT NULL DEFAULT 'Booked',
        created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())`,
      `CREATE TABLE IF NOT EXISTS market_prices (
        id serial PRIMARY KEY, class text NOT NULL, weight text, barn text, price_range text,
        report_date date, url text,
        created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())`,
      `INSERT INTO settings (key, value) VALUES
        ('deal_terms', '{"deposit":"","weighing":"","death_loss":"","pickup":"","paperwork":"Health papers as the buyer''s state requires"}'::jsonb),
        ('morning_text', '{"on":false,"phone":"979-541-6703","time":"6:00 AM","days":["Mon","Tue","Wed","Thu","Fri","Sat"],"calls":true,"money":true,"loads":true,"sellers":true,"market":false}'::jsonb),
        ('paperwork_checklist', '["Bill of sale","Pregnancy check / palpation record","Health papers for the buyer''s state","Brand or ownership papers"]'::jsonb)
       ON CONFLICT (key) DO NOTHING`,
    ],
  },
  {
    // v2: listings mirror Clay's HerdYard store. Rows with hy_id come from HerdYard.
    version: 2,
    sql: [
      `ALTER TABLE listings ADD COLUMN IF NOT EXISTS hy_id text`,
      `ALTER TABLE listings ADD COLUMN IF NOT EXISTS image text`,
      `ALTER TABLE listings ADD COLUMN IF NOT EXISTS hy_sold boolean NOT NULL DEFAULT false`,
      `ALTER TABLE listings ADD COLUMN IF NOT EXISTS hy_removed boolean NOT NULL DEFAULT false`,
      `ALTER TABLE listings ADD COLUMN IF NOT EXISTS synced_at timestamptz`,
      `CREATE UNIQUE INDEX IF NOT EXISTS listings_hy_id ON listings (hy_id) WHERE hy_id IS NOT NULL`,
    ],
  },
  {
    // v3: what a website buyer is after (becomes their wish list), and how to reach a referrer.
    version: 3,
    sql: [
      `ALTER TABLE leads ADD COLUMN IF NOT EXISTS categories text`,
      `ALTER TABLE leads ADD COLUMN IF NOT EXISTS head int`,
      `ALTER TABLE leads ADD COLUMN IF NOT EXISTS town text`,
      `ALTER TABLE leads ADD COLUMN IF NOT EXISTS referrer_phone text`,
    ],
  },
  {
    // v4: richer buyers, sending listings to buyers, holds, follow-ups, seller seasons.
    version: 4,
    sql: [
      `ALTER TABLE buyers ADD COLUMN IF NOT EXISTS buyer_type text`,
      `ALTER TABLE buyers ADD COLUMN IF NOT EXISTS months text`,
      `ALTER TABLE buyers ADD COLUMN IF NOT EXISTS need_by text`,
      `ALTER TABLE buyers ADD COLUMN IF NOT EXISTS need_date date`,
      `ALTER TABLE buyers ADD COLUMN IF NOT EXISTS max_price numeric(12,2)`,
      `ALTER TABLE buyers ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'Active'`,
      `ALTER TABLE buyers ADD COLUMN IF NOT EXISTS paused_until date`,
      `ALTER TABLE buyers ADD COLUMN IF NOT EXISTS last_contact timestamptz`,
      `ALTER TABLE buyers ADD COLUMN IF NOT EXISTS operation text`,
      `ALTER TABLE buyers ADD COLUMN IF NOT EXISTS breeds_ok text`,
      `ALTER TABLE buyers ADD COLUMN IF NOT EXISTS breeds_no text`,
      `ALTER TABLE buyers ADD COLUMN IF NOT EXISTS contact_pref text`,
      `ALTER TABLE buyers ADD COLUMN IF NOT EXISTS best_time text`,
      `ALTER TABLE buyers ADD COLUMN IF NOT EXISTS rating int`,
      `ALTER TABLE buyers ADD COLUMN IF NOT EXISTS no_texts boolean NOT NULL DEFAULT false`,
      `ALTER TABLE buyers ADD COLUMN IF NOT EXISTS reminded text`,
      `ALTER TABLE sellers ADD COLUMN IF NOT EXISTS sell_months text`,
      `ALTER TABLE sellers ADD COLUMN IF NOT EXISTS reminded text`,
      `ALTER TABLE listings ADD COLUMN IF NOT EXISTS hold_buyer_id int REFERENCES buyers(id) ON DELETE SET NULL`,
      `ALTER TABLE listings ADD COLUMN IF NOT EXISTS hold_until date`,
      `ALTER TABLE loads ADD COLUMN IF NOT EXISTS followup_done boolean NOT NULL DEFAULT false`,
      `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS seller_id int`,
      `CREATE TABLE IF NOT EXISTS sends (
        id serial PRIMARY KEY, listing_id int NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
        buyer_id int NOT NULL REFERENCES buyers(id) ON DELETE CASCADE,
        channel text, interest text NOT NULL DEFAULT 'No answer', by_name text,
        sent_at timestamptz NOT NULL DEFAULT now(),
        created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (listing_id, buyer_id))`,
    ],
  },
  {
    // v5: listings that were already sold when they first came in from HerdYard are history,
    // not new sales waiting to be recorded.
    version: 5,
    sql: [
      `ALTER TABLE listings ADD COLUMN IF NOT EXISTS hy_history boolean NOT NULL DEFAULT false`,
      `UPDATE listings l SET hy_history = true
         WHERE l.hy_id IS NOT NULL AND l.hy_sold AND NOT l.still_posted
           AND NOT EXISTS (SELECT 1 FROM deals d WHERE d.listing_id = l.id)`,
    ],
  },
  {
    // v6: referrers and the referrals they send, each with its finder's fee payout.
    version: 6,
    sql: [
      `CREATE TABLE IF NOT EXISTS referrers (
        id serial PRIMARY KEY, name text NOT NULL, phone text, email text, notes text,
        created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())`,
      `CREATE UNIQUE INDEX IF NOT EXISTS referrers_name ON referrers (lower(name))`,
      `CREATE TABLE IF NOT EXISTS referrals (
        id serial PRIMARY KEY,
        referrer_id int NOT NULL REFERENCES referrers(id) ON DELETE CASCADE,
        buyer_id int REFERENCES buyers(id) ON DELETE SET NULL,
        listing_id int REFERENCES listings(id) ON DELETE SET NULL,
        deal_id int REFERENCES deals(id) ON DELETE SET NULL,
        head int, rate numeric(10,2) NOT NULL DEFAULT 50,
        status text NOT NULL DEFAULT 'Waiting on sale',
        paid_on date, check_no text, notes text,
        created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())`,
      `CREATE UNIQUE INDEX IF NOT EXISTS referrals_deal ON referrals (deal_id) WHERE deal_id IS NOT NULL`,
      // Everyone already named as a referrer becomes a referrer record.
      `INSERT INTO referrers (name, phone)
         SELECT DISTINCT ON (lower(trim(n))) trim(n), p FROM (
           SELECT referrer AS n, referrer_phone AS p FROM leads
           UNION ALL SELECT referrer, NULL FROM deals
           UNION ALL SELECT referrer, NULL FROM buyers) x
         WHERE n IS NOT NULL AND trim(n) <> '' AND lower(trim(n)) NOT IN ('none', 'no', 'n/a')
         ORDER BY lower(trim(n)), p NULLS LAST
       ON CONFLICT DO NOTHING`,
      // Deals that already name a referrer become referrals.
      `INSERT INTO referrals (referrer_id, buyer_id, listing_id, deal_id, head, status, paid_on)
         SELECT r.id, d.buyer_id, d.listing_id, d.id, d.head,
           CASE WHEN d.referral_paid THEN 'Paid' WHEN d.stage = 'Paid' THEN 'To pay' ELSE 'Waiting on sale' END,
           CASE WHEN d.referral_paid THEN COALESCE(d.closed_on, CURRENT_DATE) END
         FROM deals d JOIN referrers r ON lower(r.name) = lower(trim(d.referrer))
       ON CONFLICT DO NOTHING`,
    ],
  },
  {
    // v7: seller form entries are tied to the seller record they created.
    version: 7,
    sql: [
      `ALTER TABLE submissions ADD COLUMN IF NOT EXISTS seller_id int REFERENCES sellers(id) ON DELETE SET NULL`,
    ],
  },
  {
    // v8: a listing knows whose cattle they are (the seller), alongside its buyer and referrer.
    version: 8,
    sql: [
      `ALTER TABLE listings ADD COLUMN IF NOT EXISTS seller_id int REFERENCES sellers(id) ON DELETE SET NULL`,
      `UPDATE listings l SET seller_id = p.seller_id FROM purchases p WHERE p.listing_id = l.id AND l.seller_id IS NULL`,
    ],
  },
  {
    // v9: every inquiry is a lead first (buyer or seller), then Clay makes them a client.
    // Referrals ride along on the lead, so a referred seller can earn the finder's fee too.
    version: 9,
    sql: [
      `ALTER TABLE leads ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'Buyer'`,
      `ALTER TABLE leads ADD COLUMN IF NOT EXISTS seller_id int REFERENCES sellers(id) ON DELETE SET NULL`,
      `ALTER TABLE leads ADD COLUMN IF NOT EXISTS weight text`,
      `ALTER TABLE referrals ADD COLUMN IF NOT EXISTS lead_id int REFERENCES leads(id) ON DELETE SET NULL`,
      `ALTER TABLE referrals ADD COLUMN IF NOT EXISTS seller_id int REFERENCES sellers(id) ON DELETE SET NULL`,
      // Seller-form entries Clay hasn't handled yet move into Leads.
      `INSERT INTO leads (kind, name, phone, email, source, referrer, wants, head, town, weight, seller_id, status, from_website, created_at)
         SELECT 'Seller', s.name, s.phone, s.email, 'Website', 'None',
                NULLIF(concat_ws('. ', NULLIF(s.kind, ''), NULLIF(s.notes, '')), ''), s.head, s.location, s.weight, s.seller_id, 'New', true, s.created_at
         FROM submissions s WHERE s.status = 'New'`,
      `UPDATE submissions SET status = 'Moved to leads' WHERE status = 'New'`,
      // Leads that already became buyers count as clients.
      `UPDATE leads SET status = 'Won' WHERE buyer_id IS NOT NULL AND status = 'Called'`,
    ],
  },
  {
    // v10: the pipeline board. One card per group of cattle, from seller lead to done.
    version: 10,
    sql: [
      `CREATE TABLE IF NOT EXISTS pipeline (
        id serial PRIMARY KEY,
        lead_id int UNIQUE REFERENCES leads(id) ON DELETE CASCADE,
        seller_id int REFERENCES sellers(id) ON DELETE SET NULL,
        listing_id int UNIQUE REFERENCES listings(id) ON DELETE SET NULL,
        stage text NOT NULL DEFAULT 'lead', notes text, done_on date,
        created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())`,
    ],
  },
  {
    // v11 (undone by v12): $50 a head is the referrer's finder's fee, not Clay's commission.
    version: 11,
    sql: [`SELECT 1`],
  },
  {
    // v12: Clay's commission isn't known yet, so clear the $50 that v11 set. The finder's fee stays $50/head.
    version: 12,
    sql: [
      `UPDATE settings SET value = value || '{"commission_per_head":""}'::jsonb
         WHERE key = 'deal_terms' AND value->>'commission_per_head' = '50'`,
    ],
  },
  {
    // v13: example data can be switched on to show how the manager is used. Example rows are
    // marked so switching it off removes exactly them, never Clay's real records.
    version: 13,
    sql: [
      `ALTER TABLE listings ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false`,
      `ALTER TABLE buyers ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false`,
      `ALTER TABLE buyer_notes ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false`,
      `ALTER TABLE leads ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false`,
      `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false`,
      `ALTER TABLE sellers ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false`,
      `ALTER TABLE purchases ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false`,
      `ALTER TABLE deals ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false`,
      `ALTER TABLE loads ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false`,
      `ALTER TABLE spend ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false`,
      `ALTER TABLE shoots ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false`,
      `ALTER TABLE sends ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false`,
      `ALTER TABLE referrers ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false`,
      `ALTER TABLE referrals ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false`,
      `ALTER TABLE pipeline ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false`,
    ],
  },
  {
    // v14: marketing spend per listing: which listing it was for, and who was paid.
    version: 14,
    sql: [
      `ALTER TABLE spend ADD COLUMN IF NOT EXISTS listing_id int REFERENCES listings(id) ON DELETE SET NULL`,
      `ALTER TABLE spend ADD COLUMN IF NOT EXISTS vendor text`,
    ],
  },
  {
    // v15: regular costs that repeat (HerdYard every month, phone bill, a photographer on retainer).
    version: 15,
    sql: [
      `CREATE TABLE IF NOT EXISTS costs (
        id serial PRIMARY KEY, vendor text NOT NULL, what text, amount numeric(12,2) NOT NULL,
        every text NOT NULL DEFAULT 'Month', started_on date NOT NULL DEFAULT CURRENT_DATE, ended_on date, notes text,
        is_demo boolean NOT NULL DEFAULT false,
        created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())`,
    ],
  },
  {
    // v16: the date each group was listed on HerdYard, so Listings can be grouped by year and month.
    version: 16,
    sql: [
      `ALTER TABLE listings ADD COLUMN IF NOT EXISTS listed_on date`,
      `UPDATE listings SET listed_on = sold_date WHERE hy_history AND listed_on IS NULL AND sold_date IS NOT NULL`,
    ],
  },
  {
    // v17: marketing runs over dates (a boosted post Dec 3–8). spent_on is the start, ends_on the end.
    version: 17,
    sql: [`ALTER TABLE spend ADD COLUMN IF NOT EXISTS ends_on date`],
  },
  {
    // v18: website stats. No names, emails or IP addresses: a random visitor id kept in the browser,
    // and the city-level location Vercel already provides.
    version: 18,
    sql: [
      `CREATE TABLE IF NOT EXISTS visits (
        id bigserial PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), vid text, sid text, path text, title text,
        ref text, source text, medium text, campaign text, device text, browser text, os text, screen_w int, lang text,
        country text, region text, city text, lat real, lng real, is_new boolean DEFAULT false,
        duration_ms int, scroll_pct int, page_h int)`,
      `CREATE INDEX IF NOT EXISTS visits_at ON visits (at)`,
      `CREATE INDEX IF NOT EXISTS visits_sid ON visits (sid)`,
      `CREATE TABLE IF NOT EXISTS site_events (
        id bigserial PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), visit_id bigint, vid text, sid text, path text,
        kind text, label text, x real, y int, page_w int, page_h int, device text)`,
      `CREATE INDEX IF NOT EXISTS site_events_at ON site_events (at)`,
      `CREATE INDEX IF NOT EXISTS site_events_path ON site_events (path, kind)`,
    ],
  },
  {
    // v19: Clay Live chat. Comments, hearts on comments, reactions to the stream, and who's watching.
    version: 19,
    sql: [
      `CREATE TABLE IF NOT EXISTS live_comments (
        id bigserial PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), vid text, name text NOT NULL, body text NOT NULL,
        likes int NOT NULL DEFAULT 0, hidden boolean NOT NULL DEFAULT false, from_clay boolean NOT NULL DEFAULT false)`,
      `CREATE INDEX IF NOT EXISTS live_comments_at ON live_comments (at)`,
      `CREATE TABLE IF NOT EXISTS live_reactions (id bigserial PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), vid text, kind text NOT NULL)`,
      `CREATE INDEX IF NOT EXISTS live_reactions_at ON live_reactions (at)`,
      `CREATE TABLE IF NOT EXISTS live_viewers (vid text PRIMARY KEY, seen timestamptz NOT NULL DEFAULT now())`,
    ],
  },
  {
    // v20: team invites. Only a hash of the invite code is stored; the link is shown once.
    version: 20,
    sql: [
      `CREATE TABLE IF NOT EXISTS invites (
        id bigserial PRIMARY KEY, token_hash text NOT NULL UNIQUE, email text NOT NULL, name text, role text NOT NULL DEFAULT 'admin',
        invited_by bigint, created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL,
        used_at timestamptz, used_by bigint, canceled_at timestamptz)`,
    ],
  },
];

export const SCHEMA_VERSION = MIGRATIONS[MIGRATIONS.length - 1].version;
