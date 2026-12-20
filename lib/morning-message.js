// Clay's morning text. Used by Settings (preview) and the server (sending).
export function localDay(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function morningMessage(data, cfg, t = localDay()) {
  const tasks = data.tasks.filter((x) => !x.done);
  const leads = data.leads.filter((x) => x.status === 'New');
  const why = { Match: 'new match', 'Wants a price': 'wants a price', 'New lead': 'new lead', 'Follow-up': 'follow up', Seller: 'seller' };
  const calls = [...tasks.map((x) => `${x.person}${why[x.kind] ? ` (${why[x.kind]})` : ''}`), ...leads.map((x) => `${x.name} (new ${x.kind === 'Seller' ? 'seller' : 'buyer'} lead)`)];
  const deposits = data.deals.filter((d) => d.stage === 'Deposit' && !d.deposit_paid);
  const sellerOwed = data.purchases.filter((p) => !p.seller_paid && p.due_on && String(p.due_on).slice(0, 10) <= t);
  const loads = data.loads.filter((l) => String(l.pickup_date || '').slice(0, 10) === t && l.status !== 'Delivered');
  const deals = new Map(data.deals.map((d) => [d.id, d]));
  const subs = leads.filter((x) => x.kind === 'Seller');
  const parts = ["Mornin' Clay. Here's today:"];
  if (cfg.calls) parts.push(calls.length ? `Calls: ${calls.length}. Start with ${calls.slice(0, 2).join(' and ')}${calls.length > 2 ? `, +${calls.length - 2} more` : ''}.` : 'Calls: nobody on the list.');
  if (cfg.money && (deposits.length || sellerOwed.length)) parts.push(`Money: ${[deposits.length ? `${deposits.length} deposit${deposits.length > 1 ? 's' : ''} due (${deposits.map((d) => d.title).join(', ')})` : '', sellerOwed.length ? `${sellerOwed.length} seller payment${sellerOwed.length > 1 ? 's' : ''} due` : ''].filter(Boolean).join('; ')}.`);
  if (cfg.loads && loads.length) parts.push(`Loads: ${loads.map((l) => `${deals.get(l.deal_id)?.title || 'load'}${l.pickup_time ? ` at ${l.pickup_time}` : ''}${l.trucker ? ` with ${l.trucker}` : ''}`).join('; ')}.`);
  if (cfg.sellers && subs.length) parts.push(`New: ${subs.length} seller${subs.length > 1 ? 's' : ''} want${subs.length > 1 ? '' : 's'} to sell cattle.`);
  if (cfg.market && data.market_prices[0]) parts.push(`Market: ${data.market_prices[0].class} ${data.market_prices[0].price_range || ''}.`);
  return parts.join('\n\n');
}

