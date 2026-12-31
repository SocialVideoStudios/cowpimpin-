# CowPimpin' website + admin

Clay Nohavitza's public website (cattle for sale, seller form, finder's fee, FAQ, contact) and the
team admin at `/admin`, in one Next.js app. Built for HerdYard custom-code hosting.

## How the database connects

Same setup as the Sweet Briar Farm site:

1. **HerdYard creates the database.** When the site is uploaded, HerdYard sees `pg` in `package.json`
   and sets up a Postgres database (Neon) that belongs to the site.
2. **HerdYard passes in the address** as private hosting settings, not in the code:
   - `DATABASE_URL`: pooled connection, used for everyday requests
   - `DATABASE_URL_UNPOOLED`: direct connection, used for table setup and upgrades
     (falls back to `DATABASE_URL` if not set)
3. **`lib/db.js` reads them when the site starts**, using the standard `pg` library.
4. **Tables build themselves** on the first request (`lib/schema.js`). A version number in the
   `settings` table keeps each upgrade from running twice, and a Postgres advisory lock stops two
   servers doing it at once. To change tables later, add a new entry with the next version number.

Check it: `/api/health` shows `"db":"ok"` when the connection works.

If the database is ever unreachable, the public website still loads (it's plain HTML), and the
admin and the website forms say the database isn't available. Nothing is lost.

Because the database belongs to HerdYard, its address and password are managed there. If the site
ever moves off HerdYard, export the data from HerdYard first.

## First sign-in

Open `/admin`. The first person to open it creates the **owner** account (name, email, password of
10+ characters). The owner adds everyone else in **Settings › Team & logins** with a starting
password, and can reset passwords there. Roles:

- **Owner:** everything, plus team, roles and password resets
- **Admin:** everything except the team; can change settings and deal terms
- **Staff:** listings, buyers, sellers, deals and money; can't change settings

Passwords are stored as scrypt hashes. Sessions are signed, http-only cookies; the signing secret is
generated once and kept in the database, so no extra settings are needed.

## What's where

- `public/index.html`, `site.css`, `site.js`: the public website (served at `/`)
- `public/cattle.html`: cattle for sale (served at `/cattle`): HerdYard storefront embed for cattle, beef and genetics
- `public/sell.html`: the seller form (served at `/sell`; link it from texts)
- `app/admin/...`, `components/admin/...`: the admin
- `app/api/...`: health, sign-in, team, data, settings, catalog import, public forms
- `lib/`: database, tables, sign-in helpers

The website's contact form and seller form save into the admin (Leads and Seller submissions).
HerdYard also keeps its own copy of forms with an email field as leads once the site is live.
Admin forms are tagged `data-champion-form="off"` so passwords and internal records never go to
HerdYard's lead capture.

Listings on the public website come from the HerdYard storefront embed (account 8047). Listings in
the admin are the team's working inventory; the HerdYard link for each one can be saved on it.

## Not connected yet

- **Morning text** is built every morning in Settings, but sending it automatically needs a texting
  service (for example Twilio). Until then it can be copied or opened in Messages.
- **Market prices** are entered by hand from USDA reports and sale barn results.
- **Catalog import** takes CSV files (save Excel or Google Sheets as CSV first).
- **Phone calls** (`/admin/calls`) come from the Sandhills call log export. Upload the CSV once a month;
  calls already uploaded are matched by their Sandhills call id and not counted twice.

## Run it yourself

```
npm install
DATABASE_URL=postgres://user:pass@host/db npm run build && npm start
```
