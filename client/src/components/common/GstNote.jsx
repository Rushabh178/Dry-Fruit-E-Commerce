const money = (v) => `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** "Includes GST …" under a total. Prices already include GST, so this never changes the amount to pay. */
export default function GstNote({ tax }) {
  if (!tax?.registered) return null;
  const total = (Number(tax.cgst) || 0) + (Number(tax.sgst) || 0) + (Number(tax.igst) || 0);
  if (total <= 0) return null;
  const split = tax.interState ? `IGST ${money(tax.igst)}` : `CGST ${money(tax.cgst)} + SGST ${money(tax.sgst)}`;
  return (
    <p className="text-xs text-stone-500">
      Includes GST {money(total)} ({split}) on {money(tax.taxable)}
    </p>
  );
}
