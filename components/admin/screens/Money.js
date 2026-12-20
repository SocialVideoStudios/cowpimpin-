'use client';
import { useState } from 'react';
import { useAdmin, byId, dealTotal, referralFee, hasReferrer, FINDERS_FEE, dealProfit } from '../store';
import { PageHead, Tabs, Stat, Card, Table, TwoLine, Badge, Btn, Empty, Modal, RecordForm, Chips, money, shortDate, today, telHref } from '../ui';
import { SPEND_FIELDS } from '../forms';

function since(period) {
  const d = new Date();
  if (period === 'month') return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  if (period === 'year') return `${d.getFullYear()}-01-01`;
  return '0000-00-00';
}
const day = (v) => (v ? String(v).slice(0, 10) : '');

export default function Money() {
  const initial = typeof window !== 'undefined' ? new URLSearchParams(location.search).get('tab') : null;
  const [tab, setTab] = useState(initial === 'payouts' ? 'payouts' : 'sales');
  const { data } = useAdmin();
  const toPay = data.deals.filter((d) => d.stage === 'Paid' && hasReferrer(d.referrer) && !d.referral_paid).length;
  return (
    <>
      <PageHead title="Money" sub="Sales, cattle purchases, marketing spend and finder's fees." />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'sales', label: 'Sales & spend' }, { id: 'payouts', label: 'Referral payouts', count: toPay ? `${toPay} to pay` : '' }]} />
      {tab === 'sales' ? <Sales /> : <Payouts />}
    </>
  );
}

function Sales() {
  const { data, create, update, remove, say } = useAdmin();
  const [period, setPeriod] = useState('month');
  const [edit, setEdit] = useState(null);
  const from = since(period);
  const buyers = byId(data.buyers);
  const closed = data.deals.filter((d) => d.stage === 'Paid' && day(d.closed_on || d.updated_at) >= from);
  const sales = closed.reduce((a, d) => a + dealTotal(d), 0);
  const commission = closed.reduce((a, d) => a + (Number(d.commission) || 0), 0);
  const purchases = data.purchases.filter((p) => day(p.bought_on) >= from).reduce((a, p) => a + (Number(p.cost) || 0), 0);
  const spendRows = data.spend.filter((s) => day(s.spent_on) >= from);
  const spend = spendRows.reduce((a, s) => a + (Number(s.amount) || 0), 0);
  const fees = closed.reduce((a, d) => a + referralFee(d), 0);
  const profits = closed.map((d) => dealProfit(d, data));
  const made = profits.reduce((a, p) => a + (p || 0), 0);
  const unknown = profits.filter((p) => p === null).length;
  const listings = byId(data.listings);
  const salesRows = [...closed].sort((a, b) => String(b.closed_on || '').localeCompare(String(a.closed_on || '')));

  const byPlatform = {};
  for (const d of closed) {
    const src = buyers.get(d.buyer_id)?.source || 'Unknown';
    byPlatform[src] = byPlatform[src] || { platform: src, deals: 0, head: 0, total: 0, spend: 0 };
    byPlatform[src].deals++; byPlatform[src].head += Number(d.head) || 0; byPlatform[src].total += dealTotal(d);
  }
  for (const s of spendRows) {
    const p = s.platform || 'Other';
    byPlatform[p] = byPlatform[p] || { platform: p, deals: 0, head: 0, total: 0, spend: 0 };
    byPlatform[p].spend += Number(s.amount) || 0;
  }
  const platforms = Object.values(byPlatform).sort((a, b) => b.total - a.total);

  return (
    <>
      <div className="bar-row"><Chips options={[{ id: 'month', label: 'This month' }, { id: 'year', label: 'This year' }, { id: 'all', label: 'All time' }]} value={period} onChange={setPeriod} /><Btn onClick={() => setEdit({})}>+ Log marketing spend</Btn></div>
      <section className="stats4">
        <Stat label="Sales in" value={money(sales)} sub={`${closed.length} closed deal${closed.length === 1 ? '' : 's'}`} tone="green" />
        <Stat label="Cattle purchases" value={money(purchases)} sub="paid to sellers" />
        <Stat label="Marketing spend" value={money(spend)} sub={`${spendRows.length} entr${spendRows.length === 1 ? 'y' : 'ies'}`} />
        <Stat label="Clay made" value={money(made)} sub={unknown ? `${unknown} deal${unknown === 1 ? '' : 's'} missing commission or cost` : fees ? `after ${money(fees)} in finder's fees` : 'after costs and fees'} tone="rust" />
      </section>
      <Card pad={false} title="Sales" right={<span className="muted small">Who bought what, and for how much</span>}>
        <Table minWidth={760} rows={salesRows}
          empty={<Empty title="No sales in this period.">Record a sale from a listing ("Record the sale") or move a deal to Paid.</Empty>}
          cols={[
            { key: 'd', label: 'Date', w: '11%', render: (d) => shortDate(d.closed_on || String(d.updated_at).slice(0, 10)) },
            { key: 'what', label: 'Cattle', w: '27%', render: (d) => <TwoLine main={listings.get(d.listing_id)?.name || d.title} sub={listings.get(d.listing_id)?.lot ? `Lot ${listings.get(d.listing_id).lot}` : null} /> },
            { key: 'who', label: 'Sold to', w: '18%', render: (d) => buyers.get(d.buyer_id)?.name || '—' },
            { key: 'head', label: 'Head', w: '8%' },
            { key: 'per', label: 'Per head', w: '11%', render: (d) => (d.head && dealTotal(d) ? money(dealTotal(d) / d.head) : '—') },
            { key: 'total', label: 'Total', w: '12%', render: (d) => money(dealTotal(d)) },
            { key: 'made', label: 'Clay made', w: '13%', render: (d) => { const p = dealProfit(d, data); return p === null ? <span className="muted small">—</span> : <strong>{money(p)}</strong>; } },
          ]} />
      </Card>
      <Card pad={false} title="Which platforms sell cattle" right={<span className="muted small">Based on where each buyer found Clay</span>}>
        <Table minWidth={620} rows={platforms} rowKey={(r) => r.platform}
          empty={<Empty title="No closed deals or spend in this period.">Close a deal (stage Paid) or log spend to see this.</Empty>}
          cols={[
            { key: 'platform', label: 'Platform', w: '28%' },
            { key: 'deals', label: 'Deals', w: '12%' },
            { key: 'head', label: 'Head sold', w: '15%' },
            { key: 'total', label: 'Sales', w: '18%', render: (r) => money(r.total) },
            { key: 'spend', label: 'Marketing spend', w: '27%', render: (r) => money(r.spend) },
          ]} />
      </Card>
      <Card pad={false} title="Marketing spend">
        <Table minWidth={560} rows={spendRows} onRow={(s) => setEdit(s)} empty={<Empty title="No spend logged in this period." />}
          cols={[
            { key: 'spent_on', label: 'Date', w: '18%', render: (s) => shortDate(s.spent_on) },
            { key: 'platform', label: 'Platform', w: '22%' },
            { key: 'note', label: 'What for', w: '40%' },
            { key: 'amount', label: 'Amount', w: '20%', render: (s) => money(s.amount, true) },
          ]} />
      </Card>
      {edit && (
        <Modal title={edit.id ? 'Edit spend' : 'Log marketing spend'} onClose={() => setEdit(null)}>
          <RecordForm fields={SPEND_FIELDS} initial={edit.id ? edit : { spent_on: today() }} onCancel={() => setEdit(null)} submitLabel="Save"
            danger={edit.id ? <Btn kind="danger" onClick={async () => { await remove('spend', edit.id); setEdit(null); }}>Delete</Btn> : null}
            onSubmit={async (v) => { if (edit.id) await update('spend', edit.id, v); else await create('spend', v); say('Saved.'); setEdit(null); }} />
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
