import { NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import usePermissions from '../../hooks/usePermissions.js';

// Every part of the Finance section, and the permission that opens it.
export const FINANCE_TABS = [
  { to: '/admin/finance', label: 'Overview', need: ['accounting.view'], end: true },
  { to: '/admin/finance/refunds', label: 'Refunds', need: ['finance.view'] },
  { to: '/admin/finance/purchase-orders', label: 'Purchase orders', need: ['accounting.view'] },
  { to: '/admin/finance/payables', label: 'Payables', need: ['accounting.view'] },
  { to: '/admin/finance/expenses', label: 'Expenses', need: ['accounting.view'] },
  { to: '/admin/finance/payroll', label: 'Payroll', need: ['accounting.payroll'] },
  { to: '/admin/finance/invoices', label: 'Invoices', need: ['accounting.view'] },
  { to: '/admin/finance/documents', label: 'Documents', need: ['accounting.view'] },
  { to: '/admin/finance/reconcile', label: 'Bank reconcile', need: ['accounting.reconcile', 'accounting.unpost', 'accounting.journal', 'accounting.reports'] },
  { to: '/admin/finance/ledger', label: 'General ledger', need: ['accounting.view'] },
  { to: '/admin/finance/journal', label: 'Journal', need: ['accounting.view'] },
  { to: '/admin/finance/reports', label: 'Reports', need: ['accounting.reports'] },
  { to: '/admin/finance/toolbox', label: 'Toolbox', need: ['accounting.redate', 'accounting.delete', 'accounting.unpost', 'accounting.audit'] },
  { to: '/admin/finance/health', label: 'Health check', need: ['accounting.view'] },
  { to: '/admin/finance/settings', label: 'Business settings', need: ['accounting.settings'] }
];

export default function FinanceShell() {
  const { loading, can } = usePermissions();
  const { pathname } = useLocation();
  if (loading) return <p className="py-10 text-center text-sm text-stone-500">Loading…</p>;

  const tabs = FINANCE_TABS.filter((t) => can(...t.need));
  const here = FINANCE_TABS.find((t) => (t.end ? pathname === t.to || pathname === `${t.to}/` : pathname.startsWith(t.to)));
  // Someone with only refund access lands on Refunds; typing a URL for a part they cannot use sends them to one they can.
  if (!tabs.length) return <p className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">Your group has no Finance access.</p>;
  if (!here || !can(...here.need)) return <Navigate to={tabs[0].to} replace />;

  return (
    <div className="space-y-5">
      <nav aria-label="Finance sections" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0 no-print">
        <div className="flex w-max min-w-full gap-1.5 border-b border-brand-200/70 pb-2 sm:w-auto sm:flex-wrap">
          {tabs.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.end}
              className={({ isActive }) =>
                `whitespace-nowrap rounded-xl px-3 py-2 text-sm transition ${isActive ? 'bg-brand-800 font-semibold text-white' : 'text-brand-700 hover:bg-brand-100'}`
              }
            >
              {t.label}
            </NavLink>
          ))}
        </div>
      </nav>
      <Outlet />
    </div>
  );
}
