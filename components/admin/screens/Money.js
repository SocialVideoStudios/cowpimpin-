'use client';
import { useState } from 'react';
import { useAdmin, byId, dealTotal, referralFee, hasReferrer, FINDERS_FEE, dealProfit, costInPeriod, monthlyRate, SOURCES, isSale, saleDate } from '../store';
import { listingSale } from '../listing-panel';
import { DealModal, exportDeals } from './Deals';
import { PageHead, Tabs, Stat, Card, Table, TwoLine, Badge, Btn, Empty, Modal, RecordForm, Chips, money, shortDate, today, telHref, ask, dateRange } from '../ui';
import { spendFields, costFields } from '../forms';

function since(period) {
  const d = new Date();
  if (period === 'month') return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  if (period === 'year') return `${d.getFullYear()}-01-01`;
  return '0000-00-00';
}
const day = (v) => (v ? String(v).slice(0, 10) : '');

export default function Money() {
  const { data, go } = useAdmin();
  const toPay = data.referrals.filter((r) => r.status === 'To pay').length;
  return (
    <>
      <PageHead title="Money" sub="Sales, costs, and what Clay kept." />
      {toPay > 0 && (
        <div className="alert">
          <span><strong>{toPay} finder's fee{toPay === 1 ? '' : 's'} to pay.</strong></span>
          <button type="button" className="linkbtn" onClick={() => go('/admin/referrals')}>Pay them</button>
        </div>
      )}
      <Sales />
    </>
  );
}

function Sales() {
  const { data, create, update, remove, say } = useAdmin();
  const [period, setPeriod] = useState('month');
  const [edit, setEdit] = useState(null);
  const [openL, setOpenL] = useState(null);
  const [costEdit, setCostEdit] = useState(null);
  const [dealOpen, setDealOpen] = useState(null);
  const from = since(period);
  const buyers = byId(data.buyers);
  const soldAll = data.deals.filter((d) => isSale(d) && saleDate(d) >= from);
  const closed = soldAll.filter((d) => d.stage === 'Paid');
  const waiting = soldAll.filter((d) => d.stage !== 'Paid');
  const waitingAmt = waiting.reduce((a, d) => a + dealTotal(d), 0);
  const sales = closed.reduce((a, d) => a + dealTotal(d), 0);
  const commission = closed.reduce((a, d) => a + (Number(d.commission) || 0), 0);
  const purchases = data.purchases.filter((p) => p.seller_paid && day(p.paid_on || p.bought_on) >= from).reduce((a, p) => a + (Number(p.cost) || 0), 0);
  const spendRows = data.spend.filter((s) => day(s.spent_on) >= from);
  const spend = spendRows.reduce((a, s) => a + (Number(s.amount) || 0), 0);
  // Marketing grouped by listing: how much, where, who was paid, and what Clay kept on the sale.
  const groups = new Map();
  for (const x of spendRows) {
    const key = x.listing_id || 'none';
    const g = groups.get(key) || { key, total: 0, where: {}, who: new Set() };
    g.total += Number(x.amount) || 0;
    const who = x.vendor || x.platform || 'Other';
    g.where[who] = (g.where[who] || 0) + (Number(x.amount) || 0);
    groups.set(key, g);
  }
  const byListing = [...groups.values()].map((g) => {
    const l = g.key === 'none' ? null : data.listings.find((y) => y.id === g.key);
    const sale = l ? listingSale(l, data) : null;
    return {
      key: String(g.key), total: g.total, where: Object.entries(g.where).sort((a2, b2) => b2[1] - a2[1]), who: [...g.who],
      name: l ? l.name : 'General marketing', sub: l ? [l.lot ? `Lot ${l.lot}` : '', l.status].filter(Boolean).join(' · ') : 'Not tied to one listing',
      sold: Boolean(sale), made: sale ? dealProfit(sale, data) : null,
    };
  }).sort((a2, b2) => (a2.key === 'none') - (b2.key === 'none') || b2.total - a2.total);
  const fees = closed.reduce((a, d) => a + referralFee(d), 0);
  const profits = closed.map((d) => dealProfit(d, data));
  const made = profits.reduce((a, p) => a + (p || 0), 0);
  const unknown = profits.filter((p) => p === null).length;
  // Regular costs (monthly and so on) that came due in this period, and general marketing not tied to a listing.
  const to = new Date().toISOString().slice(0, 10);
  const costRows = [...data.costs].map((c) => ({ ...c, inPeriod: costInPeriod(c, from === '0000-00-00' ? '1900-01-01' : from, to), active: !c.ended_on || String(c.ended_on).slice(0, 10) >= to }));
  const regular = costRows.reduce((a, c) => a + c.inPeriod, 0);
  const perMonth = costRows.filter((c) => c.active).reduce((a, c) => a + monthlyRate(c), 0);
  const general = spendRows.filter((x) => !x.listing_id).reduce((a, x) => a + (Number(x.amount) || 0), 0);
  const kept = made - general - regular;
  const listings = byId(data.listings);
  const salesRows = [...soldAll].sort((a, b) => saleDate(b).localeCompare(saleDate(a)));

  const byPlatform = {};
  for (const d of closed) {
    const src = buyers.get(d.buyer_id)?.source || 'Unknown';
    byPlatform[src] = byPlatform[src] || { platform: src, leads: 0, deals: 0, head: 0, total: 0, spend: 0 };
    byPlatform[src].deals++; byPlatform[src].head += Number(d.head) || 0; byPlatform[src].total += dealTotal(d);
  }
  for (const s of spendRows) {
    // Only marketing paid to a platform buyers find Clay on (Facebook, Cattle Alert…) belongs here.
    const p = SOURCES.find((x) => x.toLowerCase() === String(s.vendor || s.platform || '').toLowerCase());
    if (!p) continue;
    byPlatform[p] = byPlatform[p] || { platform: p, leads: 0, deals: 0, head: 0, total: 0, spend: 0 };
    byPlatform[p].spend += Number(s.amount) || 0;
  }
  // Leads that came in from each platform in this period.
  for (const ld of data.leads.filter((x) => day(x.created_at) >= from)) {
    const p = ld.source || 'Other';
    byPlatform[p] = byPlatform[p] || { platform: p, leads: 0, deals: 0, head: 0, total: 0, spend: 0 };
    byPlatform[p].leads += 1;
  }
  const platforms = Object.values(byPlatform).sort((a, b) => b.total - a.total || b.leads - a.leads);

  return (
    <>
      <div className="bar-row"><Chips options={[{ id: 'month', label: 'This month' }, { id: 'year', label: 'This year' }, { id: 'all', label: 'All time' }]} value={period} onChange={setPeriod} /><Btn onClick={() => setEdit({})}>+ Log marketing spend</Btn></div>
      <section className="stats4">
        <Stat label="Sales in" value={money(sales)} sub={`${closed.length} paid${waiting.length ? ` · ${money(waitingAmt)} waiting` : ''}`} tone="green" />
        <Stat label="Paid to sellers" value={money(purchases)} sub="sale minus commission" />
        <Stat label="Costs" value={money(spend + regular)} sub={`Marketing ${money(spend)} · Regular ${money(regular)}`} />
        <Stat label="Clay kept" value={money(kept)} sub={unknown ? `${unknown} sale${unknown === 1 ? '' : 's'} missing Clay's commission` : "after finder's fees, marketing and regular costs"} tone="rust" />
      </section>
      <Card pad={false} title="Sales" right={<><span className="muted small">Tap a sale to open the deal</span><Btn className="hide-sm" small kind="ghost" disabled={!data.deals.length} onClick={() => exportDeals(data)}>Export</Btn></>}>
        <Table minWidth={760} rows={salesRows} onRow={(d) => setDealOpen(d)}
          empty={<Empty title="No sales in this period.">Record a sale from a listing ("Record the sale") or move a deal to Paid.</Empty>}
          cols={[
            { key: 'd', label: 'Date', w: '11%', render: (d) => shortDate(saleDate(d)) },
            { key: 'what', label: 'Cattle', w: '27%', render: (d) => <TwoLine main={listings.get(d.listing_id)?.name || d.title} sub={listings.get(d.listing_id)?.lot ? `Lot ${listings.get(d.listing_id).lot}` : null} /> },
            { key: 'who', label: 'Sold to', w: '18%', render: (d) => buyers.get(d.buyer_id)?.name || '—' },
            { key: 'head', label: 'Head', w: '8%' },
            { key: 'per', label: 'Per head', w: '11%', render: (d) => (d.head && dealTotal(d) ? money(dealTotal(d) / d.head) : '—') },
            { key: 'total', label: 'Total', w: '12%', render: (d) => <TwoLine main={money(dealTotal(d))} sub={d.stage === 'Paid' ? null : 'Not paid yet'} /> },
            { key: 'made', label: 'Clay made', w: '13%', render: (d) => { if (d.stage !== 'Paid') return <span className="muted small">when paid</span>; const p = dealProfit(d, data); return p === null ? <span className="muted small">—</span> : <strong>{money(p)}</strong>; } },
          ]} />
      </Card>
      <Card pad={false} title="Which platforms work" right={<span className="muted small">Leads, sales and marketing, by where people found Clay</span>}>
        <Table minWidth={620} rows={platforms} rowKey={(r) => r.platform}
          empty={<Empty title="Nothing in this period yet.">Leads, sales and marketing show up here as they come in.</Empty>}
          cols={[
            { key: 'platform', label: 'Platform', w: '24%' },
            { key: 'leads', label: 'Leads', w: '11%' },
            { key: 'deals', label: 'Deals', w: '11%' },
            { key: 'head', label: 'Head sold', w: '13%' },
            { key: 'total', label: 'Sales', w: '15%', render: (r) => money(r.total) },
            { key: 'spend', label: 'Marketing', w: '26%', render: (r) => money(r.spend) },
          ]} />
      </Card>
      <Card pad={false} title="Regular costs" right={<><span className="muted small">{money(perMonth)} a month</span><Btn small onClick={() => setCostEdit({})}>+ Add a regular cost</Btn></>}>
        <Table minWidth={720} rows={costRows} onRow={(c) => setCostEdit(c)}
          empty={<Empty title="No regular costs yet." action={<Btn onClick={() => setCostEdit({})}>+ Add a regular cost</Btn>}>Add what Clay pays every month or year, like HerdYard or his phone bill. It counts toward every month on its own.</Empty>}
          cols={[
            { key: 'vendor', label: 'Paid to', w: '28%', render: (c) => <TwoLine main={c.vendor} sub={c.what} /> },
            { key: 'amt', label: 'Amount', w: '18%', render: (c) => <strong>{money(c.amount, true)} <span className="muted small">/ {String(c.every || 'Month').toLowerCase()}</span></strong> },
            { key: 'since', label: 'Since', w: '16%', render: (c) => shortDate(c.started_on) },
            { key: 'st', label: 'Status', w: '16%', render: (c) => (c.active ? <Badge kind="green">Paying</Badge> : <Badge kind="gray">Stopped {shortDate(c.ended_on)}</Badge>) },
            { key: 'p', label: period === 'month' ? 'This month' : period === 'year' ? 'This year' : 'All time', w: '22%', render: (c) => money(c.inPeriod, true) },
          ]} />
      </Card>
      <Card pad={false} title="Marketing by listing" right={<span className="muted small">Tap one to see its expenses below</span>}>
        <Table minWidth={820} rows={byListing} rowKey={(r) => r.key} onRow={(r) => setOpenL(openL === r.key ? null : r.key)}
          empty={<Empty title="No marketing logged in this period." action={<Btn onClick={() => setEdit({})}>+ Log marketing spend</Btn>}>Log what was spent, on which listing, where and with who.</Empty>}
          cols={[
            { key: 'l', label: 'Listing', w: '28%', render: (r) => <TwoLine main={r.name} sub={r.sub} /> },
            { key: 'amt', label: 'Spent', w: '11%', render: (r) => <strong>{money(r.total, true)}</strong> },
            { key: 'where', label: 'Vendors', w: '41%', render: (r) => r.where.map(([k, v]) => `${k} ${money(v)}`).join(' · ') },
            { key: 'made', label: 'Clay made', w: '20%', render: (r) => (r.made === null ? <span className="muted small">{r.sold ? '—' : 'Not sold yet'}</span> : <TwoLine main={<strong>{money(r.made)}</strong>} sub="after finder's fee and marketing" />) },
          ]} />
      </Card>
      <Card pad={false} title={openL ? `Expenses: ${byListing.find((r) => r.key === openL)?.name || ""}` : "Every expense"} right={openL ? <button type="button" className="linkbtn small" onClick={() => setOpenL(null)}>Show all</button> : null}>
        <Table minWidth={760} rows={openL ? spendRows.filter((x) => String(x.listing_id || "none") === openL) : spendRows} onRow={(s) => setEdit(s)} empty={<Empty title="No spend logged in this period." />}
          cols={[
            { key: 'spent_on', label: 'Ran', w: '16%', render: (s) => dateRange(s.spent_on, s.ends_on) },
            { key: 'listing', label: 'Listing', w: '28%', render: (s) => listings.get(s.listing_id)?.name || <span className="muted small">General marketing</span> },
            { key: 'vendor', label: 'Vendor', w: '18%', render: (s) => s.vendor || s.platform || <span className="muted small">—</span> },
            { key: 'note', label: 'What for', w: '24%' },
            { key: 'amount', label: 'Amount', w: '12%', render: (s) => money(s.amount, true) },
          ]} />
      </Card>
      {dealOpen && <DealModal deal={dealOpen} onClose={() => setDealOpen(null)} />}
      {costEdit && (
        <Modal title={costEdit.id ? 'Edit regular cost' : 'Add a regular cost'} onClose={() => setCostEdit(null)}>
          <RecordForm fields={costFields(data.costs, data.spend)} initial={costEdit.id ? costEdit : { every: 'Month', started_on: today() }} onCancel={() => setCostEdit(null)} submitLabel="Save"
            danger={costEdit.id ? <Btn kind="danger" onClick={async () => { if (await ask(`Delete ${costEdit.vendor}? To keep its history, set the date you stopped paying instead.`)) { await remove('costs', costEdit.id); setCostEdit(null); } }}>Delete</Btn> : null}
            onSubmit={async (v) => { if (costEdit.id) await update('costs', costEdit.id, v); else await create('costs', v); say(`${v.vendor} saved.`); setCostEdit(null); }} />
        </Modal>
      )}
      {edit && (
        <Modal title={edit.id ? 'Edit spend' : 'Log marketing spend'} onClose={() => setEdit(null)}>
          <RecordForm fields={spendFields(data.listings, data.spend)} initial={edit.id ? { ...edit, listing_id: edit.listing_id ? String(edit.listing_id) : '' } : { spent_on: today() }} onCancel={() => setEdit(null)} submitLabel="Save"
            danger={edit.id ? <Btn kind="danger" onClick={async () => { if (await ask('Delete this expense?')) { await remove('spend', edit.id); setEdit(null); } }}>Delete</Btn> : null}
            onSubmit={async (v) => { const row = { ...v, platform: v.vendor, listing_id: v.listing_id ? Number(v.listing_id) : null }; if (edit.id) await update('spend', edit.id, row); else await create('spend', row); say('Saved.'); setEdit(null); }} />
        </Modal>
      )}
    </>
  );
}

function Payouts() {
  const { data, update, say } = useAdmin();
  const buyers = byId(data.buyers);
  const rows = data.deals.filter((d) => d.stage === 'Paid' && hasReferrer(d.referrer));
  const toPay = rows.filter((d) => !d.referral_paid);
  const ms = since('month');
  const paidMonth = rows.filter((d) => d.referral_paid && day(d.referral_paid_on) >= ms);
  const headMonth = rows.filter((d) => day(d.closed_on) >= ms).reduce((a, d) => a + (Number(d.head) || 0), 0);
  const pending = data.deals.filter((d) => d.stage !== 'Paid' && hasReferrer(d.referrer));
  // A referrer's phone, from the website's "send Clay a buyer" form.
  const refPhone = new Map();
  for (const l of data.leads) if (hasReferrer(l.referrer) && l.referrer_phone && !refPhone.has(l.referrer.toLowerCase())) refPhone.set(l.referrer.toLowerCase(), l.referrer_phone);
  const phoneOf = (name) => refPhone.get(String(name || '').toLowerCase());

  function exportCsv() {
    const lines = [['Referrer', 'Referrer phone', 'Buyer', 'Deal', 'Closed', 'Head', 'Fee', 'Paid', 'Paid on', 'Check']];
    for (const d of rows) lines.push([d.referrer, phoneOf(d.referrer) || '', buyers.get(d.buyer_id)?.name || '', d.title, day(d.closed_on), d.head || 0, referralFee(d), d.referral_paid ? 'Yes' : 'No', day(d.referral_paid_on), d.referral_check || '']);
    const csv = lines.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = `finders-fees-${today()}.csv`; a.click();
  }
  async function markPaid(d) {
    const check = prompt('Check number or note (optional):', '') ?? null;
    if (check === null) return;
    await update('deals', d.id, { referral_paid: true, referral_paid_on: today(), referral_check: check });
    say(`Marked ${d.referrer}'s finder's fee as paid.`);
  }
  return (
    <>
      <section className="stats3">
        <Stat label="To pay" value={money(toPay.reduce((a, d) => a + referralFee(d), 0))} sub={`${new Set(toPay.map((d) => d.referrer)).size} referrer(s)`} tone={toPay.length ? 'rust' : undefined} />
        <Stat label="Paid this month" value={money(paidMonth.reduce((a, d) => a + referralFee(d), 0))} sub={`${paidMonth.length} payout(s)`} />
        <Stat label="Head referred" value={`${headMonth} hd`} sub="closed this month" />
      </section>
      <Card pad={false} title="Finder's fees" right={<><span className="muted small">${FINDERS_FEE} a head when the sale closes and funds clear.</span><Btn small kind="ghost" onClick={exportCsv} disabled={!rows.length}>Export for Laura</Btn></>}>
        <Table minWidth={820} rows={rows}
          empty={<Empty title="No finder's fees yet.">Deals with a referrer show here once they're marked Paid.</Empty>}
          cols={[
            { key: 'referrer', label: 'Referrer', w: '18%', render: (d) => <TwoLine main={d.referrer} sub={<>sent {buyers.get(d.buyer_id)?.name || 'a buyer'}{phoneOf(d.referrer) && <> · <a href={telHref(phoneOf(d.referrer))}>{phoneOf(d.referrer)}</a></>}</>} /> },
            { key: 'title', label: 'Deal', w: '24%', render: (d) => <TwoLine main={d.title} sub={d.closed_on ? `Closed ${shortDate(d.closed_on)}` : null} /> },
            { key: 'head', label: 'Head', w: '8%' },
            { key: 'fee', label: "Finder's fee", w: '20%', render: (d) => <>{d.head || 0} × $50 = <strong>{money(referralFee(d))}</strong></> },
            { key: 'st', label: 'Status', w: '14%', render: (d) => (d.referral_paid ? <Badge kind="green">Paid {shortDate(d.referral_paid_on)}</Badge> : <Badge kind="rust">To pay</Badge>) },
            { key: 'a', label: '', w: '16%', render: (d) => (d.referral_paid ? <span className="muted small">{d.referral_check ? `Check ${d.referral_check}` : ''}</span> : <Btn small kind="ghost" onClick={() => markPaid(d)}>Mark paid</Btn>) },
          ]} />
        {rows.length > 0 && (
          <div className="card-foot tot"><span>Total</span><span>{rows.reduce((a, d) => a + (Number(d.head) || 0), 0)} hd</span><strong>{money(rows.reduce((a, d) => a + referralFee(d), 0))}</strong></div>
        )}
      </Card>
      {pending.length > 0 && <p className="muted small">{pending.length} open deal{pending.length > 1 ? 's have' : ' has'} a referrer and will show here once paid: {pending.map((d) => `${d.title} (${d.referrer})`).join(', ')}.</p>}
    </>
  );
}
