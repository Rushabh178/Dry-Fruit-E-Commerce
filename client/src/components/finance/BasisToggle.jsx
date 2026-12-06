// Switches between the two sets of books. Accrual counts income and costs when they are earned or billed;
// cash counts them only when money actually moves.
export default function BasisToggle({ value, onChange }) {
  const options = [
    ['accrual', 'Accrual book', 'Counts sales and vendor bills when they happen'],
    ['cash', 'Cash book', 'Counts money only when it is received or paid']
  ];
  return (
    <div className="no-print">
      <div role="radiogroup" aria-label="Accounting basis" className="inline-flex rounded-xl border border-brand-200 bg-white p-1">
        {options.map(([key, label, hint]) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={value === key}
            title={hint}
            onClick={() => onChange(key)}
            className={`rounded-lg px-3 py-1.5 text-sm transition ${value === key ? 'bg-brand-800 font-semibold text-white' : 'text-brand-700 hover:bg-brand-50'}`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
