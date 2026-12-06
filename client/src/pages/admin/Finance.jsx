import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useLiveVersion } from '../../components/live/Live.jsx';
import usePermissions from '../../hooks/usePermissions.js';
import { downloadFinanceCsv, getFinanceSummary, listFinanceRefunds } from '../../services/admin/financeApi.js';
import { decideRefund } from '../../services/orders/ordersApi.js';

const inr = (value) => `₹${Number(value || 0).toLocaleString('en-IN')}`;
const when = (value) => (value ? new Date(value).toLocaleString('en-IN') : '—');

const OUTCOMES = {
  needs_action: { label: 'Needs refund decision', tone: 'bg-amber-100 text-amber-800' },
  failed: { label: 'Refund failed — retry', tone: 'bg-rose-100 text-rose-800' },
  processing: { label: 'Refund in progress', tone: 'bg-sky-100 text-sky-800' },
  refunded: { label: 'Refunded', tone: 'bg-emerald-100 text-emerald-800' },
  rejected: { label: 'Refund rejected', tone: 'bg-stone-200 text-stone-700' },
  missing: { label: 'Paid, no refund raised', tone: 'bg-rose-100 text-rose-800' },
  not_paid: { label: 'Not paid — nothing to refund', tone: 'bg-stone-100 text-stone-600' }
};
const TABS = ['all', 'needs_action', 'failed', 'processing', 'refunded', 'rejected', 'missing', 'not_paid'];
const WHO = { customer: 'Customer', admin: 'Store', delivery: 'Delivery person', system: 'System (payment expired)' };

function Stat({ label, value, hint, tone = 'text-brand-900' }) {
  return (
    <div className="rounded-2xl border border-brand-100 bg-white p-4 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-stone-500">{label}</p>
      <p className={`mt-1 text-2xl font-semibold ${tone}`}>{value}</p>
      {hint ? <p className="text-xs text-stone-500">{hint}</p> : null}
    </div>
  );
}

function RefundActions({ row, onDone }) {
  const [busy, setBusy] = useState(false);
  const [amount, setAmount] = useState('');
  const open = ['needs_action', 'failed'].includes(row.outcome);
  if (!open) return null;

  async function run(payload, confirmText) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    try {
      await decideRefund(row.paymentId, payload);
      toast.success(payload.action === 'reject' ? 'Refund rejected.' : 'Refund sent.');
      onDone();
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Could not complete the refund.');
      onDone();
    } finally {
      setBusy(false);
    }
  }

  const value = amount === '' ? row.paidAmount : Number(amount);
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <input
        type="number"
        min="1"
        max={row.paidAmount}
        step="0.01"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        placeholder={`Full ${inr(row.paidAmount)}`}
        className="h-9 w-32 rounded-xl border border-brand-200 bg-white px-2 text-xs outline-none"
        aria-label="Refund amount (leave empty for the full amount)"
      />
      <button
        type="button"
        disabled={busy || !(value > 0) || value > row.paidAmount}
        onClick={() =>
          run(
            { action: 'process', ...(amount === '' ? {} : { amount: Number(amount) }) },
            `Send ${inr(value)} back to the customer's original payment method?`
          )
        }
        className="h-9 rounded-xl bg-brand-800 px-3 text-xs font-semibold text-white disabled:opacity-50"
      >
        {busy ? 'Working…' : row.outcome === 'failed' ? `Retry ${inr(value)}` : `Refund ${inr(value)}`}
      </button>
      {row.outcome === 'needs_action' ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            const reason = window.prompt('Why is this refund rejected? (shown to the customer)');
            if (reason !== null) run({ action: 'reject', reason: reason.trim() || 'Refund not approved' });
          }}
          className="h-9 rounded-xl border border-rose-200 px-3 text-xs font-semibold text-rose-700 disabled:opacity-50"
        >
          Reject
        </button>
      ) : null}
    </div>
  );
}

export default function FinancePage() {
  const { can } = usePermissions();
  const canRefund = can('payments.refund');
  const liveVersion = useLiveVersion();
  const [summary, setSummary] = useState(null);
  const [data, setData] = useState({ rows: [], total: 0, page: 1, pageSize: 25 });
  const [outcome, setOutcome] = useState('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      Promise.all([getFinanceSummary(), listFinanceRefunds({ outcome, q: query, page })])
        .then(([s, list]) => {
          if (!active) return;
          setSummary(s);
          setData(list);
        })
        .catch(() => {
          if (active && liveVersion === 0) toast.error('Could not load finance data.');
        })
        .finally(() => active && setLoading(false));
    }, query ? 300 : 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [outcome, query, page, liveVersion, reload]);

  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-brand-900">Refunds &amp; cancelled orders</h1>
          <p className="text-sm text-stone-600">Money collected, and what happened to the money on every cancelled order.</p>
        </div>
        <button
          type="button"
          onClick={() => downloadFinanceCsv({ outcome, q: query }).catch(() => toast.error('Export failed.'))}
          className="h-10 rounded-2xl border border-brand-200 bg-white px-4 text-sm font-semibold text-brand-800"
        >
          Download CSV
        </button>
      </div>

      {summary ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Collected" value={inr(summary.collected)} hint={`${summary.paymentsCount} payments`} />
          <Stat label="Refunded" value={inr(summary.refunded)} hint={`${summary.refundsCount} refunds`} />
          <Stat label="Net revenue" value={inr(summary.net)} tone="text-emerald-700" />
          <Stat
            label="Still to refund"
            value={inr(summary.awaitingRefund)}
            hint={`${summary.counts.needs_action + summary.counts.failed} need action`}
            tone={summary.awaitingRefund > 0 ? 'text-amber-700' : 'text-brand-900'}
          />
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        {TABS.map((tab) => {
          const count = tab === 'all' ? summary?.cancelledOrders : summary?.counts?.[tab];
          return (
            <button
              key={tab}
              type="button"
              onClick={() => {
                setOutcome(tab);
                setPage(1);
              }}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${
                outcome === tab ? 'border-brand-700 bg-brand-800 text-white' : 'border-brand-200 bg-white text-brand-700'
              }`}
            >
              {tab === 'all' ? 'All cancelled' : OUTCOMES[tab].label}
              {count !== undefined ? ` (${count})` : ''}
            </button>
          );
        })}
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
          }}
          placeholder="Search order, customer, payment id…"
          className="ml-auto h-9 w-64 rounded-xl border border-brand-200 bg-white px-3 text-sm outline-none"
        />
      </div>

      <div className="overflow-x-auto rounded-2xl border border-brand-100 bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-brand-50/70 text-xs uppercase tracking-[0.1em] text-stone-500">
            <tr>
              <th className="px-3 py-2">Order</th>
              <th className="px-3 py-2">Customer</th>
              <th className="px-3 py-2">Cancelled</th>
              <th className="px-3 py-2">Paid</th>
              <th className="px-3 py-2">Refund</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="5" className="px-3 py-6 text-center text-stone-500">Loading…</td></tr>
            ) : data.rows.length === 0 ? (
              <tr><td colSpan="5" className="px-3 py-6 text-center text-stone-500">Nothing here.</td></tr>
            ) : (
              data.rows.map((row) => {
                const meta = OUTCOMES[row.outcome];
                return (
                  <tr key={row.orderId} className="border-t border-brand-100 align-top">
                    <td className="px-3 py-3">
                      <p className="font-mono text-xs text-stone-700">#{row.orderId.slice(-8).toUpperCase()}</p>
                      <p className="text-xs text-stone-500">Total {inr(row.orderTotal)}</p>
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-medium text-brand-900">{row.customer.name || '—'}</p>
                      <p className="text-xs text-stone-500">{row.customer.email}</p>
                    </td>
                    <td className="px-3 py-3">
                      <p className="text-xs text-stone-700">
                        {WHO[row.cancelledBy] || 'Unknown'} · {when(row.cancelledAt)}
                      </p>
                      <p className="max-w-[220px] text-xs text-stone-500">
                        {[row.cancelReason, row.cancelNote].filter(Boolean).join(' — ') || 'No reason given'}
                      </p>
                    </td>
                    <td className="px-3 py-3 font-medium">{row.paidAmount ? inr(row.paidAmount) : '—'}</td>
                    <td className="px-3 py-3">
                      <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${meta.tone}`}>{meta.label}</span>
                      {row.outcome === 'refunded' ? (
                        <p className="mt-1 text-xs text-stone-600">
                          {inr(row.refundAmount)} · {when(row.refundProcessedAt)}
                          {row.razorpayRefundId ? <span className="block font-mono">{row.razorpayRefundId}</span> : null}
                        </p>
                      ) : null}
                      {row.refundReason && ['needs_action', 'failed', 'rejected'].includes(row.outcome) ? (
                        <p className="mt-1 max-w-[240px] text-xs text-stone-600">{row.refundReason}</p>
                      ) : null}
                      {row.refundError ? <p className="mt-1 max-w-[240px] text-xs text-rose-700">Gateway: {row.refundError}</p> : null}
                      {canRefund ? <RefundActions row={row} onDone={() => setReload((n) => n + 1)} /> : null}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {pages > 1 ? (
        <div className="flex items-center justify-end gap-2 text-sm">
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-xl border border-brand-200 px-3 py-1.5 disabled:opacity-40">Previous</button>
          <span className="text-stone-600">Page {page} of {pages}</span>
          <button type="button" disabled={page >= pages} onClick={() => setPage((p) => p + 1)} className="rounded-xl border border-brand-200 px-3 py-1.5 disabled:opacity-40">Next</button>
        </div>
      ) : null}
    </section>
  );
}
