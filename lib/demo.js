// Example data: a manager that looks like it's been running for a few months, so Clay can see
// how everything fits together. Every row added here is marked is_demo. Switching it off deletes
// those rows and anything added since that hangs off them, and nothing else.
import { pool, ensureSchema, getSetting, setSetting } from './db';

const DAY = 864e5;
const ago = (n) => new Date(Date.now() - n * DAY);
const day = (n) => ago(n).toISOString().slice(0, 10); // n days ago (negative = ahead)
const phone = (i) => `979-555-${String(1100 + i).padStart(4, '0')}`;

const SELLERS = [
  ['Henry Zboril', 'Edna, TX'], ['Gary Sitka', 'Ganado, TX'], ['Leon Krenek', 'Louise, TX'], ['Walter Sumbera', 'Wharton, TX'],
  ['Alvin Kana', 'Hallettsville, TX'], ['Jerry Danek', 'Yoakum, TX'], ['Doug Rychlik', 'Cuero, TX'], ['Earl Bazan', 'Victoria, TX'],
  ['Glen Kutach', 'Bay City, TX'], ['Ross Novosad', 'Columbus, TX'], ['Victor Hanzelka', 'Eagle Lake, TX'], ['Clyde Mudd', 'El Campo, TX'],
];
const REFERRERS = [
  'Joe Brazda', 'Larry Svoboda', 'Mike Chupik', 'Tommy Zarsky', 'Randy Pavliska', 'Billy Sustala', 'Gene Mynar', 'Ray Kopecky',
  'Donnie Faltysek', 'Curtis Vacek', 'Pete Barta', 'Kenny Machacek', 'Steve Bubela', 'Bobby Hollas', 'Wayne Kalina', 'Darrell Stancik',
  'Rusty Holik', 'Frank Zettler', 'Lloyd Kuenstler', 'Butch Vrazel',
];
// name, town, type, categories, min, max, max $/hd, need_by, status, days since talked, rating, operation, source, referred-by index
const BUYERS = [
  ['Travis Kocurek', 'Rosenberg, TX', 'Repeat', 'Pairs, Young cows', 20, 40, 3600, 'Now', 'Active', 2, 5, 'Cow-calf, 400 acres', 'Facebook', null],
  ['Cody Bures', 'Needville, TX', 'Repeat', 'Pairs', 25, 35, 3500, 'This season', 'Active', 6, 4, 'Cow-calf', 'Referral', 0],
  ['Wyatt Janak', 'Brenham, TX', 'Seasonal', 'Bred females', 40, 60, 2500, 'This season', 'Active', 9, 4, 'Commercial cow-calf', 'Cattle Alert', null],
  ['Dale Hrncir', 'Giddings, TX', 'One-time', 'Bred heifers', 15, 25, 3000, 'Now', 'Active', 4, 3, 'Small place, starting a herd', 'Referral', 1],
  ['Justin Pesek', 'Sealy, TX', 'Repeat', 'Pairs', 30, 45, 3600, 'Now', 'Active', 12, 5, 'Cow-calf, leases 900 acres', 'Facebook', null],
  ['Ronnie Matula', 'Weimar, TX', 'Repeat', 'Stocker, Feeder', 60, 120, 1800, 'Now', 'Active', 3, 4, 'Stocker operator', 'Referral', 2],
  ['Garrett Zapalac', 'Schulenburg, TX', 'Seasonal', 'Pairs', 30, 50, 3600, 'This season', 'Active', 15, 4, 'Cow-calf', 'Website', null],
  ['Clint Haas', 'Shiner, TX', 'Repeat', 'Bred heifers', 15, 25, 3000, 'Now', 'Active', 8, 5, 'Purebred and commercial', 'Referral', 3],
  ['Blake Sablatura', 'Hallettsville, TX', 'Repeat', 'Young cows', 20, 35, 2600, 'This season', 'Active', 20, 3, 'Cow-calf', 'Instagram', null],
  ['Kyle Mikulenka', 'Cuero, TX', 'One-time', 'Feeder', 50, 70, 2000, 'Now', 'Active', 25, 3, 'Grass operation', 'Referral', 4],
  ['Marty Chovanec', 'Yoakum, TX', 'Repeat', 'Pairs', 20, 30, 3400, 'This season', 'Active', 30, 4, 'Cow-calf', 'Call / text', null],
  ['Lance Rodriguez', 'Victoria, TX', 'Repeat', 'Registered', 10, 20, 3800, 'Now', 'Active', 35, 5, 'Registered Angus', 'Referral', 5],
  ['Brett Wied', 'Columbus, TX', 'Seasonal', 'Bred heifers', 25, 40, 2800, 'This season', 'Active', 40, 4, 'Cow-calf', 'Referral', 6],
  ['Dusty Kallus', 'Eagle Lake, TX', 'Repeat', 'Bred females', 40, 60, 2500, 'Now', 'Active', 50, 4, 'Commercial cow-calf', 'Facebook', null],
  ['Shane Hajovsky', 'Bay City, TX', 'One-time', 'Pairs', 20, 30, 3300, 'This season', 'Active', 70, 3, 'Small place', 'Referral', 7],
  ['Trey Nohl', 'Wharton, TX', 'Repeat', 'Bred heifers', 30, 45, 2800, 'Now', 'Active', 1, 4, 'Cow-calf', 'Referral', 12],
  ['Jake Petrusek', 'Ganado, TX', 'Seasonal', 'Bred heifers, Bred females', 30, 50, 2700, 'This season', 'Active', 5, 3, 'Cow-calf', 'Referral', 13],
  ['Colby Rahlwes', 'Edna, TX', 'Repeat', 'Pairs', 20, 30, 3500, 'Now', 'Active', 2, 4, 'Cow-calf', 'Facebook', null],
  ['Hunter Kubena', 'Louise, TX', 'One-time', 'Pairs', 15, 25, 3300, 'Just looking', 'Paused', 100, 2, 'Weekend place', 'TikTok', null],
  ['Luke Strauss', 'Palacios, TX', 'Repeat', 'Replacement heifers', 40, 70, 2200, 'Now', 'Active', 7, 4, 'Cow-calf', 'Cattle Alert', null],
];
// name, category, breed, head, price, unit, town, seller index, days since listed, stage
const LISTINGS = [
  ['38 Head Brangus Bred Heifers', 'Bred heifers', 'Brangus', 38, 2650, 'per head', 'Edna, TX', 0, 3, 'listed'],
  ['25 Black Baldy Pairs', 'Pairs', 'Black Baldy', 25, 3400, 'per pair', 'Ganado, TX', 1, 5, 'listed'],
  ['60 Head Angus Replacement Heifers', 'Replacement heifers', 'Angus', 60, 2100, 'per head', 'Louise, TX', 2, 8, 'listed'],
  ['12 Registered Brahman Heifers', 'Registered', 'Brahman', 12, 3100, 'per head', 'Wharton, TX', 3, 10, 'listed'],
  ['2 Red Angus Herd Bulls', 'Herd sire', 'Red Angus', 2, 6500, 'per head', 'Hallettsville, TX', 4, 12, 'listed'],
  ['45 Head F1 Tiger Stripe Cows', 'Young cows', 'F1 Brahman x Hereford', 45, 2400, 'per head', 'Yoakum, TX', 5, 16, 'sold'],
  ['30 Charolais x Angus Pairs', 'Pairs', 'Charolais x Angus', 30, 3250, 'per pair', 'Cuero, TX', 6, 18, 'sold'],
  ['50 Head Bred Commercial Cows', 'Bred females', 'Commercial', 50, 2200, 'per head', 'Victoria, TX', 7, 22, 'committed'],
  ['20 Head Simbrah Bred Heifers', 'Bred heifers', 'Simbrah', 20, 2800, 'per head', 'Bay City, TX', 8, 25, 'committed'],
  ['35 Angus Pairs, Fall Calves', 'Pairs', 'Angus', 35, 3500, 'per pair', 'Columbus, TX', 9, 30, 'buyer_paid'],
  ['80 Head Stocker Steers, 550 lb', 'Stocker', 'Mixed', 80, 1650, 'per head', 'Eagle Lake, TX', 10, 34, 'buyer_paid'],
  ['40 Brangus Pairs', 'Pairs', 'Brangus', 40, 3300, 'per pair', 'El Campo, TX', 11, 38, 'trucking'],
  ['18 Head Beefmaster Bred Heifers', 'Bred heifers', 'Beefmaster', 18, 2700, 'per head', 'Edna, TX', 0, 41, 'trucking'],
  ['28 Head Hereford Young Cows', 'Young cows', 'Hereford', 28, 2350, 'per head', 'Louise, TX', 1, 45, 'delivered'],
  ['60 Head Feeder Heifers, 700 lb', 'Feeder', 'Mixed', 60, 1850, 'per head', 'Wharton, TX', 2, 50, 'delivered'],
  ['22 Red Brangus Pairs', 'Pairs', 'Red Brangus', 22, 3150, 'per pair', 'Ganado, TX', 3, 55, 'seller_paid'],
  ['15 Registered Angus Heifers', 'Registered', 'Angus', 15, 3400, 'per head', 'Shiner, TX', 4, 60, 'seller_paid'],
  ['33 Head Black Baldy Bred Heifers', 'Bred heifers', 'Black Baldy', 33, 2600, 'per head', 'Schulenburg, TX', 5, 66, 'referrer_paid'],
  ['48 Head Angus x Brahman Cows', 'Bred females', 'F1 Angus x Brahman', 48, 2300, 'per head', 'Weimar, TX', 6, 74, 'done'],
  ['26 Charolais Pairs', 'Pairs', 'Charolais', 26, 3200, 'per pair', 'Sealy, TX', 7, 85, 'done'],
];
const ORDER = ['listed', 'sold', 'committed', 'buyer_paid', 'trucking', 'delivered', 'seller_paid', 'referrer_paid', 'done'];
const at = (stage, s) => ORDER.indexOf(stage) >= ORDER.indexOf(s);
const TRUCKERS = [['Larry Kahlich Trucking', '979-555-1201'], ['Double K Cattle Hauling', '979-555-1202'], ['Rafael Ortiz', '361-555-1203']];

export async function demoStatus() {
  return (await getSetting('demo')) || { on: false };
}

export async function seedDemo() {
  await ensureSchema();
  if ((await demoStatus()).on) return { already: true };
  const c = await pool().connect();
  const ins = async (table, row) => {
    const keys = Object.keys(row).filter((k) => row[k] !== undefined);
    const r = await c.query(
      `INSERT INTO ${table} (${[...keys, 'is_demo'].join(', ')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')}, true) RETURNING id`,
      keys.map((k) => row[k])
    );
    return r.rows[0].id;
  };
  try {
    await c.query('BEGIN');
    const sellers = [];
    for (const [i, [name, town]] of SELLERS.entries()) {
      sellers.push(await ins('sellers', { name, town, phone: phone(300 + i), sell_months: i % 3 === 0 ? 'Mar, Apr' : i % 3 === 1 ? 'Sep, Oct' : null, created_at: ago(120 - i) }));
    }
    const referrers = [];
    for (const [i, name] of REFERRERS.entries()) {
      referrers.push(await ins('referrers', { name, phone: phone(500 + i), notes: i % 4 === 0 ? 'Sale barn regular' : i % 4 === 1 ? 'Neighbor of a buyer' : null, created_at: ago(110 - i) }));
    }
    const buyers = [];
    for (const [i, b] of BUYERS.entries()) {
      const [name, town, type, cats, min, max, price, need, status, talked, rating, op, source, ref] = b;
      buyers.push(await ins('buyers', {
        name, town, phone: phone(i), email: `${name.split(' ')[0].toLowerCase()}@example.com`, buyer_type: type, categories: cats,
        months: type === 'Seasonal' ? 'Sep, Oct' : null, head_min: min, head_max: max, max_price: price, need_by: need, status,
        paused_until: status === 'Paused' ? day(-45) : null, last_contact: ago(talked).toISOString(), rating, operation: op, source,
        referrer: ref === null ? 'None' : REFERRERS[ref], pays: i % 5 === 4 ? 'Slow' : 'On time', contact_pref: i % 3 === 0 ? 'Text' : 'Call',
        looking_for: `${cats.split(',')[0]}, ${min}–${max} head`, created_at: ago(100 - i * 3),
      }));
    }

    // Listings, and for each, what has happened so far.
    const listings = []; const deals = {};
    for (const [i, L] of LISTINGS.entries()) {
      const [name, category, breed, head, price, unit, location, sIdx, listedAgo, stage] = L;
      const sold = at(stage, 'buyer_paid');
      const lid = await ins('listings', {
        name, category, breed, head, price: `$${price.toLocaleString('en-US')}`, price_unit: unit, location, lot: `EX${101 + i}`,
        status: stage === 'listed' ? 'Available' : sold ? 'Sold' : 'Pending', sold_date: sold ? day(listedAgo - 8) : null,
        seller_id: sellers[sIdx], photos: 6 + (i % 5), videos: 1, created_at: ago(listedAgo), listed_on: day(listedAgo),
      });
      listings.push(lid);
      if (stage !== 'listed') {
        const bIdx = i - 5; // listings 5..19 sold to buyers 0..14
        const total = price * head; const commission = Math.round(total * 0.03); // example: 3% of the sale
        const stageName = at(stage, 'buyer_paid') ? 'Paid' : stage === 'committed' ? 'Deposit' : 'Offer';
        const ref = BUYERS[bIdx][13];
        const did = await ins('deals', {
          title: `${name} to ${BUYERS[bIdx][0]}`, listing_id: lid, buyer_id: buyers[bIdx], stage: stageName,
          priced_by: unit === 'per pair' ? 'Per pair' : 'Per head', price, head, commission,
          deposit: stage === 'committed' ? Math.round(total * 0.1) : null, deposit_paid: stage === 'committed' ? true : null,
          deposit_due: stage === 'committed' ? day(listedAgo - 6) : null,
          referrer: ref === null ? 'None' : REFERRERS[ref], referral_paid: at(stage, 'referrer_paid') && ref !== null,
          referral_paid_on: at(stage, 'referrer_paid') && ref !== null ? day(Math.max(1, listedAgo - 20)) : null,
          closed_on: sold ? day(listedAgo - 8) : null, created_at: ago(listedAgo - 4),
          notes: i === 6 ? 'Buyer wants them preg-checked before he commits.' : null,
        });
        deals[i] = { did, total, commission, bIdx, listedAgo, head };
        if (ref !== null) {
          const paid = at(stage, 'referrer_paid');
          await ins('referrals', {
            referrer_id: referrers[ref], buyer_id: buyers[bIdx], listing_id: lid, deal_id: did, head, rate: 50,
            status: paid ? 'Paid' : sold ? 'To pay' : 'Waiting on sale', paid_on: paid ? day(Math.max(1, listedAgo - 20)) : null,
            check_no: paid ? String(4100 + i) : null, created_at: ago(listedAgo - 3),
          });
        }
        if (at(stage, 'trucking')) {
          const [trucker, tphone] = TRUCKERS[i % 3];
          const delivered = at(stage, 'delivered');
          await ins('loads', {
            deal_id: did, pickup_date: delivered ? day(listedAgo - 12) : day(-(i % 4) - 2), pickup_time: '7:00 AM',
            route_from: location, route_to: BUYERS[bIdx][1], trucker, trucker_phone: tphone, miles: 40 + i * 7,
            freight: null, head_loaded: head, notes: 'Buyer pays freight',  status: delivered ? 'Delivered' : 'Scheduled', followup_done: at(stage, 'done'),
          });
        }
        if (at(stage, 'seller_paid')) {
          await ins('purchases', {
            seller_id: sellers[sIdx], listing_id: lid, description: name, head, cost: total - commission, seller_paid: true,
            paid_on: day(Math.max(1, listedAgo - 16)), bought_on: day(Math.max(1, listedAgo - 16)), notes: `Check #${5200 + i}`,
          });
        }
      }
      await ins('pipeline', { listing_id: lid, seller_id: sellers[sIdx], stage, done_on: stage === 'done' ? day(listedAgo - 25) : null, created_at: ago(listedAgo + 10) });
    }

    // Someone sent Clay a seller: the finder's fee follows that seller's cattle.
    for (const [ref, li] of [[8, 9], [9, 19]]) {
      const L = LISTINGS[li]; const paid = at(L[9], 'referrer_paid');
      await ins('referrals', {
        referrer_id: referrers[ref], seller_id: sellers[L[7]], listing_id: listings[li], head: L[3], rate: 50,
        status: paid ? 'Paid' : 'To pay', paid_on: paid ? day(Math.max(1, L[8] - 20)) : null, check_no: paid ? String(4300 + li) : null,
        notes: 'Sent the seller', created_at: ago(L[8] + 5),
      });
    }
    // Buyers who were referred and haven't bought yet.
    for (const bIdx of [15, 16]) {
      await ins('referrals', { referrer_id: referrers[BUYERS[bIdx][13]], buyer_id: buyers[bIdx], rate: 50, status: 'Waiting on sale', created_at: ago(20 - bIdx) });
    }

    // Leads: buyers and sellers who reached out, at different stages.
    const buyerLeads = [
      ['Carlos Mendez', 'Pairs', 25, 'Bay City, TX', 'Website', 'None', 'New', 'Looking for 25 pairs with fall calves.', 0],
      ['Tyler Hlavinka', 'Bred heifers', 30, 'Victoria, TX', 'Referral', REFERRERS[10], 'New', 'Wants bred heifers calving in March.', 1],
      ['Matt Wisian', 'Feeder', 80, 'El Campo, TX', 'Facebook', 'None', 'New', '80 feeder steers for wheat pasture.', 0],
      ['Jesse Kolacny', 'Young cows', 20, 'Columbus, TX', 'Referral', REFERRERS[11], 'Called', 'Talked Tuesday. Wants to see videos first.', 2],
      ['Brandon Pohl', 'Registered', 10, 'Brenham, TX', 'Instagram', 'None', 'Called', 'Registered Brahman heifers for his kids to show.', 3],
      ['Sam Price', 'Pairs', 5, 'Houston, TX', 'Website', 'None', 'Lost', 'Wanted 5 pairs delivered to Houston. Too small and too far.', 6],
    ];
    for (const [i, [name, cats, head, town, source, referrer, status, wants, daysAgo]] of buyerLeads.entries()) {
      const lid = await ins('leads', { kind: 'Buyer', name, phone: phone(700 + i), source, referrer, status, wants, categories: cats, head, town, from_website: source === 'Website', created_at: ago(daysAgo + 0.3) });
      if (referrer !== 'None') {
        await ins('referrals', { referrer_id: referrers[REFERRERS.indexOf(referrer)], lead_id: lid, rate: 50, status: 'Waiting on sale', created_at: ago(daysAgo) });
      }
    }
    // Seller leads, on the pipeline before their cattle are listed.
    const sellerLeads = [
      ['Mark Pustka', 'Pairs', 30, '1100 lb', 'Edna, TX', 'New', 'lead', 'Spring pairs, calves at side.', 0],
      ['Dennis Kahanek', 'Bred heifers', 25, '950 lb', 'Ganado, TX', 'New', 'lead', 'Bred to a low birthweight Angus bull.', 1],
      ['Joe Vrba', 'Young cows', 40, '1150 lb', 'Hallettsville, TX', 'Called', 'contacted', 'Cutting back after the dry summer.', 3],
      ['Ruben Garza', 'Stocker', 70, '500 lb', 'Victoria, TX', 'Called', 'contacted', 'Steers off grass in about a month.', 4],
      ['Ken Stavinoha', 'Bred females', 35, '1200 lb', 'Shiner, TX', 'Won', 'agreement', 'Signed. Wants them sold by February.', 7],
      ['Albert Mican', 'Pairs', 20, '1050 lb', 'Hallettsville, TX', 'Won', 'photos', 'Anna is shooting photos and video Thursday.', 9],
    ];
    for (const [i, [name, cat, head, weight, town, status, stage, wants, daysAgo]] of sellerLeads.entries()) {
      const sid = status === 'Won' ? await ins('sellers', { name, town, phone: phone(800 + i), created_at: ago(daysAgo) }) : null;
      const lid = await ins('leads', { kind: 'Seller', name, phone: phone(800 + i), source: i % 2 ? 'Call / text' : 'Website', referrer: i === 4 ? REFERRERS[14] : 'None', status, wants: `${cat}. ${wants}`, head, weight, town, seller_id: sid, from_website: i % 2 === 0, created_at: ago(daysAgo + 0.5) });
      if (i === 4) await ins('referrals', { referrer_id: referrers[14], lead_id: lid, seller_id: sid, rate: 50, status: 'Waiting on sale', notes: 'Sent the seller', created_at: ago(daysAgo) });
      await ins('pipeline', { lead_id: lid, seller_id: sid, stage, notes: i === 4 ? 'Agreement signed Monday.' : null, created_at: ago(daysAgo) });
      if (stage === 'photos') await ins('shoots', { shoot_date: day(-3), shoot_time: '9:00 AM', place: `${name} place, ${town}`, who: 'Anna', status: 'Booked' });
    }

    // Who Clay needs to call.
    const L0 = LISTINGS[0];
    await ins('tasks', { person: BUYERS[15][0], phone: phone(15), kind: 'Match', reason: `Matches ${L0[0]} · ${L0[3]} hd`, buyer_id: buyers[15], listing_id: listings[0], due: day(0), created_at: ago(1) });
    await ins('tasks', { person: BUYERS[16][0], phone: phone(16), kind: 'Match', reason: `Matches ${L0[0]} · ${L0[3]} hd`, buyer_id: buyers[16], listing_id: listings[0], due: day(0), created_at: ago(1) });
    await ins('tasks', { person: BUYERS[17][0], phone: phone(17), kind: 'Wants a price', reason: `Asked for a price on ${LISTINGS[1][0]}`, buyer_id: buyers[17], listing_id: listings[1], due: day(-1), created_at: ago(0.4) });
    await ins('tasks', { person: BUYERS[19][0], phone: phone(19), kind: 'Follow-up', reason: "Said he'd decide after the sale barn Saturday", buyer_id: buyers[19], due: day(3), created_at: ago(6) });
    await ins('tasks', { person: BUYERS[8][0], phone: phone(8), kind: 'Follow-up', reason: 'Check the cows settled in after delivery', buyer_id: buyers[8], listing_id: listings[13], due: day(0), created_at: ago(2) });
    await ins('tasks', { person: SELLERS[9][0], phone: phone(309), kind: 'Follow-up', reason: 'Ask when his spring calves will be ready to sell', seller_id: sellers[9], due: day(-2), created_at: ago(3) });

    // Sent to buyers, and how interested they were.
    const sendsFor = [[0, 15, 'Interested'], [0, 16, 'Wants a price'], [0, 17, 'No answer'], [0, 19, 'Passed'], [1, 17, 'Wants a price'], [1, 0, 'Interested'], [2, 19, 'Interested'], [3, 11, 'No answer']];
    for (const [li, bi, interest] of sendsFor) {
      await ins('sends', { listing_id: listings[li], buyer_id: buyers[bi], channel: 'Text', interest, by_name: 'Clay', sent_at: ago(LISTINGS[li][8] - 1) });
    }
    // A hold: Luke wants the heifers if his banker says yes.
    await c.query('UPDATE listings SET hold_buyer_id = $2, hold_until = $3 WHERE id = $1', [listings[2], buyers[19], day(-2)]);

    // Notes on buyers.
    const notes = [[0, 'Buys every spring and fall. Pays the same day.'], [4, 'Likes pairs with calves under 300 lb.'], [5, 'Will take as many 500 lb steers as we can find.'], [11, 'Wants papers and EPDs on everything.'], [13, 'Needs them delivered, no trailer.'], [18, 'On hold until he finishes his fences.']];
    for (const [bi, body] of notes) await ins('buyer_notes', { buyer_id: buyers[bi], author: 'Clay', body, created_at: ago(BUYERS[bi][9] + 1) });

    // Marketing spend.
    // Marketing per listing: where it went and who was paid. li = listing index, or null for general marketing.
    const spend = [
      [0, 2, 'Facebook', 'Facebook', 150, 'Boosted post, 5 days'], [0, 3, 'Photo / video', 'Anna Kubala', 250, 'Photos and drone video'],
      [1, 4, 'Photo / video', 'Anna Kubala', 200, 'Photos and walk-through video'], [1, 3, 'Cattle Alert', 'Cattle Alert', 45, 'Featured listing'],
      [5, 15, 'Facebook', 'Facebook', 120, 'Boosted post'], [7, 21, 'Photo / video', 'Anna Kubala', 250, 'Photos and video'],
      [9, 29, 'Facebook', 'Facebook', 180, 'Boosted post, 7 days'], [9, 28, 'Photo / video', 'Anna Kubala', 250, 'Photos and video'],
      [11, 37, 'Instagram', 'Instagram', 60, 'Reel promotion'], [13, 44, 'Radio / paper', 'Wharton Journal-Spectator', 90, 'Classified ad'],
      [17, 65, 'Facebook', 'Facebook', 140, 'Boosted post'], [17, 64, 'Photo / video', 'Anna Kubala', 250, 'Photos and video'],
      [19, 84, 'Printing', 'El Campo Printing', 75, 'Flyers for the sale barn'],
      [null, 25, 'Printing', 'El Campo Printing', 85, 'Hats and business cards'], [null, 40, 'Facebook', 'Facebook', 100, 'Page ad, general'],
    ];
    for (const [li, d, platform, vendor, amount, note] of spend) {
      const days = /(\d+) days/.exec(note); // "Boosted post, 5 days" ran over several days
      await ins('spend', { spent_on: day(d), ends_on: days ? day(d - Number(days[1]) + 1) : null, platform: vendor, vendor, amount, note, listing_id: li === null ? null : listings[li] });
    }

    // Regular costs.
    const costs = [['HerdYard', 'Website and listings', 500, 'Month', 150], ['Verizon', 'Cell phone', 140, 'Month', 400], ['Anna Kubala', 'Photo and video retainer', 400, 'Month', 120],
      ['Facebook', 'Page ads', 200, 'Month', 90], ['Hlavinka CPA', 'Bookkeeping', 175, 'Month', 300], ['Texas Farm Bureau', 'Liability insurance', 1200, 'Year', 200],
      ['Cattle Alert', 'Featured seller plan', 60, 'Month', 240, 30]];
    for (const [vendor, what, amount, every, startedAgo, stoppedAgo] of costs) {
      await ins('costs', { vendor, what, amount, every, started_on: day(startedAgo), ended_on: stoppedAgo ? day(stoppedAgo) : null });
    }

    await c.query('COMMIT');
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
  await setSetting('demo', { on: true, at: new Date().toISOString() });
  return { ok: true };
}

export async function clearDemo() {
  await ensureSchema();
  const c = await pool().connect();
  const ids = (t) => `(SELECT id FROM ${t} WHERE is_demo)`;
  const steps = [
    `DELETE FROM pipeline WHERE is_demo OR listing_id IN ${ids('listings')} OR lead_id IN ${ids('leads')} OR seller_id IN ${ids('sellers')}`,
    `DELETE FROM referrals WHERE is_demo OR referrer_id IN ${ids('referrers')} OR buyer_id IN ${ids('buyers')} OR seller_id IN ${ids('sellers')}
       OR listing_id IN ${ids('listings')} OR lead_id IN ${ids('leads')} OR deal_id IN ${ids('deals')}`,
    `DELETE FROM loads WHERE is_demo OR deal_id IN (SELECT id FROM deals WHERE is_demo OR listing_id IN ${ids('listings')} OR buyer_id IN ${ids('buyers')})`,
    `DELETE FROM sends WHERE is_demo OR listing_id IN ${ids('listings')} OR buyer_id IN ${ids('buyers')}`,
    `DELETE FROM tasks WHERE is_demo OR buyer_id IN ${ids('buyers')} OR listing_id IN ${ids('listings')} OR seller_id IN ${ids('sellers')}`,
    `DELETE FROM buyer_notes WHERE is_demo OR buyer_id IN ${ids('buyers')}`,
    `DELETE FROM purchases WHERE is_demo OR seller_id IN ${ids('sellers')} OR listing_id IN ${ids('listings')}`,
    `DELETE FROM shoots WHERE is_demo OR listing_id IN ${ids('listings')}`,
    `DELETE FROM deals WHERE is_demo OR listing_id IN ${ids('listings')} OR buyer_id IN ${ids('buyers')}`,
    `DELETE FROM leads WHERE is_demo OR buyer_id IN ${ids('buyers')} OR seller_id IN ${ids('sellers')} OR listing_id IN ${ids('listings')}`,
    `DELETE FROM spend WHERE is_demo`,
    `DELETE FROM costs WHERE is_demo`,
    `DELETE FROM listings WHERE is_demo`,
    `DELETE FROM buyers WHERE is_demo`,
    `DELETE FROM sellers WHERE is_demo`,
    `DELETE FROM referrers WHERE is_demo`,
  ];
  try {
    await c.query('BEGIN');
    for (const q of steps) await c.query(q);
    await c.query('COMMIT');
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
  await setSetting('demo', { on: false });
  return { ok: true };
}
