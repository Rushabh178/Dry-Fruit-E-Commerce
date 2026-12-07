// The "printed page" look shared by the financial reports: letterhead, ruled columns, accounting number format.

/** Two decimals, negatives in brackets, nil shown as a dash. The sheet says the amounts are in rupees. */
export function fig(value) {
  const n = Number(value) || 0;
  if (!n) return '–';
  const text = Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return n < 0 ? `(${text})` : text;
}

export const rh = 'border-y-2 border-stone-800 px-1.5 py-2 text-[10px] sm:whitespace-nowrap sm:px-3 sm:text-[11px] font-bold uppercase tracking-[0.08em] text-stone-700';
export const rc = 'px-1.5 py-1.5 align-top text-xs sm:px-3 sm:text-sm';
export const rn = `${rc} whitespace-nowrap text-right tabular-nums`;
export const line = 'border-b border-stone-100';
export const subtotal = 'border-t border-stone-400 bg-stone-50 font-semibold';
export const grand = 'border-y-4 border-double border-stone-800 font-bold';

export default function ReportSheet({ company, title, period, basis, subtitle, footer, narrow = false, children }) {
  return (
    <article className={`mx-auto rounded-xl border border-stone-200 bg-white px-3 py-6 text-stone-900 shadow-sm sm:px-8 ${narrow ? 'max-w-3xl' : ''}`}>
      <header className="mb-5 text-center">
        {company ? <p className="text-sm font-semibold uppercase tracking-[0.2em] text-brand-700">{company}</p> : null}
        <h2 className="mt-1 text-xl font-semibold text-stone-900">{title}</h2>
        <p className="text-sm text-stone-600">{period}</p>
        <p className="text-xs text-stone-500">{subtitle || `${basis === 'cash' ? 'Cash' : 'Accrual'} basis`} · Amounts in ₹</p>
      </header>
      <div className="overflow-x-auto">{children}</div>
      {footer ? <p className="mt-4 text-xs text-stone-500">{footer}</p> : null}
    </article>
  );
}
