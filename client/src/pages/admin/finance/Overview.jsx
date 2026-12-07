import { Link } from 'react-router-dom';
import usePermissions from '../../../hooks/usePermissions.js';
import { accounting } from '../../../services/admin/accountingApi.js';
import { getFinanceSummary } from '../../../services/admin/financeApi.js';
import { Card, Loading, Stat, inr, useLoad } from '../../../components/finance/ui.jsx';

export default function FinanceOverview() {
  const { can } = usePermissions();
  const overview = useLoad(() => accounting.overview());
  const health = useLoad(() => accounting.health());
  const refunds = useLoad(() => (can('finance.view') ? getFinanceSummary() : Promise.resolve(null)), [can('finance.view')]);
  const o = overview.data;
  const failing = health.data?.checks?.filter((c) => !c.ok) || [];
  const needAction = refunds.data ? refunds.data.counts.needs_action + refunds.data.counts.failed : 0;

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-brand-900">Finance</h1>
        <p className="text-sm text-stone-600">Cash, what you owe vendors, and whether the books agree.</p>
      </div>

      {health.data ? (
        failing.length ? (
          <Link to="/admin/finance/health" className="block rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            <strong>{failing.length} problem{failing.length > 1 ? 's' : ''} in the books:</strong> {failing.map((c) => c.title).join(' · ')} — open Health check to fix.
          </Link>
        ) : (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">✓ Books balance and agree with payments and vendor bills.</div>
        )
      ) : null}

      {needAction > 0 ? (
        <Link to="/admin/finance/refunds" className="block rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <strong>{needAction} refund{needAction > 1 ? 's' : ''} need action</strong> (waiting for a decision, or the gateway failed). Open Refunds.
        </Link>
      ) : null}

      {overview.loading ? <Loading /> : o ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Bank" value={inr(o.bank)} />
            <Stat label="Cash in hand" value={inr(o.cash)} />
            {o.gateway ? <Stat label="Razorpay Clearing" value={inr(o.gateway)} hint="Not yet moved to the bank account" /> : null}
            <Stat label="Stock value (bought)" value={inr(o.inventory)} />
            <Stat label="Owed to vendors" value={inr(o.billsOwed)} hint={`${o.openBills} open bill${o.openBills === 1 ? '' : 's'}`} tone={o.billsOwed ? 'text-amber-700' : 'text-brand-900'} />
            <Stat label="Overdue to vendors" value={inr(o.billsOverdue)} tone={o.billsOverdue ? 'text-rose-700' : 'text-brand-900'} />
            <Stat label="Sales" value={inr(o.sales)} hint={`Excl. GST · refunded ${inr(o.refunds)} · GST owed ${inr(o.gstPayable)}`} />
            <Stat label="Open purchase orders" value={o.openPurchaseOrders} />
          </div>
          <Card>
            <h2 className="mb-2 text-sm font-semibold text-brand-900">How the money is tracked</h2>
            <ul className="list-disc space-y-1 pl-5 text-sm text-stone-600">
              <li>Every captured payment and every sent refund is posted to the ledger automatically.</li>
              <li>Purchase orders become vendor bills; paying a bill posts to the ledger and creates a payment voucher.</li>
              <li>All purchase orders, vouchers and receipts are kept together under <Link className="font-semibold text-brand-700 underline" to="/admin/finance/documents">Documents</Link>.</li>
              <li>Entries are never edited or deleted. A mistake is fixed by reversing it (Journal), so there is always a trail.</li>
            </ul>
          </Card>
        </>
      ) : null}
    </section>
  );
}
