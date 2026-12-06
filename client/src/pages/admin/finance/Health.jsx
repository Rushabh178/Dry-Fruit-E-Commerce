import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import usePermissions from '../../../hooks/usePermissions.js';
import { accounting } from '../../../services/admin/accountingApi.js';
import { Btn, Card, Loading, useAction, useLoad } from '../../../components/finance/ui.jsx';

// What to do when a check fails.
const HOW_TO_FIX = {
  tb: ['Open the Journal and look for a recent entry that looks wrong; reverse it and post it again correctly.', '/admin/finance/journal'],
  entries: ['An entry that does not balance on its own was damaged. Reverse it (if it was manual) or contact the developer if it was automatic.', '/admin/finance/journal'],
  accounts: ['A posting points to an account that no longer exists. Re-create the account with that code under General ledger, or reverse the entry.', '/admin/finance/ledger'],
  sync: ['Use “Re-post missing entries”. If it fails again, the error shown tells you which account or amount is the problem.', ''],
  missing: ['Use “Re-post missing entries” to post every captured payment and sent refund that is not in the ledger yet.', ''],
  sales_tally: ['Use “Re-post missing entries”. If it still differs, a sale entry was reversed or an amount was changed after posting.', '/admin/finance/journal'],
  refunds_tally: ['Use “Re-post missing entries”. If a refund shows as sent in Refunds but is missing here, re-post will add it.', '/admin/finance/refunds'],
  ap_tally: ['Payables should equal unpaid vendor bills. Reverse any manual entry that touched Accounts Payable, or correct the bill under Payables.', '/admin/finance/payables'],
  gateway: ['More was refunded than was received. Check the refund amounts on the Refunds tab and any manual entries on Razorpay Clearing.', '/admin/finance/refunds']
};

export default function HealthPage() {
  const { can } = usePermissions();
  const q = useLoad(() => accounting.health());
  const [busy, act] = useAction();
  const d = q.data;

  async function repost() {
    const r = await act(() => accounting.sync());
    if (!r.ok) return;
    const { sales, refunds, error } = r.result || {};
    if (error) toast.error(`Could not finish: ${error}`);
    else toast.success(sales + refunds ? `Posted ${sales} sale(s) and ${refunds} refund(s).` : 'Nothing was missing.');
    q.reload();
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-brand-900">Health check</h1>
          <p className="text-sm text-stone-600">Does the ledger agree with itself, with the payments received, and with vendor bills?</p>
        </div>
        <div className="flex gap-2">
          <Btn variant="ghost" onClick={q.reload} disabled={q.loading}>Run again</Btn>
          {can('accounting.journal') ? <Btn onClick={repost} disabled={busy}>{busy ? 'Working…' : 'Re-post missing entries'}</Btn> : null}
        </div>
      </div>

      {q.loading && !d ? <Loading /> : d ? (
        <>
          <p className={`rounded-2xl px-4 py-3 text-sm font-semibold ${d.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>
            {d.ok ? '✓ Everything agrees.' : `✗ ${d.checks.filter((c) => !c.ok).length} check(s) need attention.`}
          </p>
          <div className="space-y-2">
            {d.checks.map((c) => (
              <Card key={c.key} className={c.ok ? '' : 'border-rose-200'}>
                <div className="flex items-start gap-3">
                  <span className={`mt-0.5 text-lg ${c.ok ? 'text-emerald-600' : 'text-rose-600'}`} aria-hidden="true">{c.ok ? '✓' : '✗'}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-brand-900">{c.title}</p>
                    <p className="text-sm text-stone-600">{c.detail}</p>
                    {!c.ok && HOW_TO_FIX[c.key] ? (
                      <p className="mt-1.5 text-sm text-stone-700">
                        <strong>How to fix:</strong> {HOW_TO_FIX[c.key][0]}{' '}
                        {HOW_TO_FIX[c.key][1] ? <Link className="font-semibold text-brand-700 underline" to={HOW_TO_FIX[c.key][1]}>Go there</Link> : null}
                      </p>
                    ) : null}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
}
