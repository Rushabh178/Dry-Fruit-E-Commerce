// GST maths for customer invoices — pure functions, whole paise only so the invoice always adds up.
//
// Rules this follows:
//  - Shop prices are GST-inclusive: the customer pays the price shown, so the tax is carved out of it.
//  - Discount and delivery are spread over the item lines in proportion to their value (delivery goes with the
//    goods it ships, which is how a composite supply is taxed), so every line carries its own tax.
//  - Same state as the seller → CGST + SGST (half each). Another state → IGST.
//  - A seller with no GSTIN is not registered and cannot charge GST: the invoice shows no tax.
import { fromPaise, toPaise } from './ledger.math.js';

export const GST_RATES = [0, 0.25, 3, 5, 12, 18, 28];

/** "Tamil Nadu", "tamilnadu" and " TAMIL  NADU " are the same state. */
export const normState = (state) => String(state || '').toLowerCase().replace(/[^a-z]/g, '');

export const GSTIN_PATTERN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const PAN_PATTERN = /^[A-Z]{5}\d{4}[A-Z]$/;
export const FSSAI_PATTERN = /^\d{14}$/;

/** Splits `amount` (paise) in proportion to `weights`, to the paisa, so the parts always add back to `amount`. */
export function allocate(amount, weights) {
  const sum = weights.reduce((s, w) => s + w, 0);
  if (!weights.length) return [];
  if (sum <= 0) return weights.map((_, i) => (i === 0 ? amount : 0));
  const exact = weights.map((w) => (amount * w) / sum);
  const parts = exact.map(Math.floor);
  let rest = amount - parts.reduce((s, p) => s + p, 0);
  const byFraction = exact.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let k = 0; rest > 0 && k < byFraction.length; k += 1, rest -= 1) parts[byFraction[k][1]] += 1;
  return parts;
}

/**
 * items: [{ name, hsn, quantity, unitPrice, gstRate (null = use defaultRate) }]
 * Returns the lines and totals. `total` is what the customer paid and is always matched exactly.
 */
export function computeInvoice({ items, deliveryFee = 0, discount = 0, total, defaultRate = 0, registered = true, interState = false }) {
  const gross = items.map((i) => Math.round(Number(i.quantity) * toPaise(i.unitPrice)));
  const discountShare = allocate(toPaise(discount), gross);
  const deliveryShare = allocate(toPaise(deliveryFee), gross);
  const adjusted = gross.map((g, i) => g - discountShare[i] + deliveryShare[i]);

  // Whatever the order total says wins (coupon rounding etc.); the difference goes on the biggest line.
  const diff = toPaise(total) - adjusted.reduce((s, a) => s + a, 0);
  if (diff !== 0 && adjusted.length) {
    const biggest = adjusted.indexOf(Math.max(...adjusted));
    adjusted[biggest] += diff;
  }

  const sums = { taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 };
  const lines = items.map((item, i) => {
    const rate = registered ? Number(item.gstRate ?? defaultRate) || 0 : 0;
    const rateBp = Math.round(rate * 100);
    const taxable = Math.round((adjusted[i] * 10000) / (10000 + rateBp));
    const tax = adjusted[i] - taxable;
    const igst = interState ? tax : 0;
    const cgst = interState ? 0 : Math.floor(tax / 2);
    const sgst = interState ? 0 : tax - cgst;
    sums.taxable += taxable;
    sums.cgst += cgst;
    sums.sgst += sgst;
    sums.igst += igst;
    sums.total += adjusted[i];
    return {
      name: item.name,
      hsn: item.hsn || '',
      quantity: Number(item.quantity),
      unitPrice: fromPaise(toPaise(item.unitPrice)),
      gstRate: rate,
      taxable: fromPaise(taxable),
      cgst: fromPaise(cgst),
      sgst: fromPaise(sgst),
      igst: fromPaise(igst),
      total: fromPaise(adjusted[i])
    };
  });
  return {
    lines,
    taxable: fromPaise(sums.taxable),
    cgst: fromPaise(sums.cgst),
    sgst: fromPaise(sums.sgst),
    igst: fromPaise(sums.igst),
    total: fromPaise(sums.total)
  };
}

/** Financial year label for a date: 1 April 2026 – 31 March 2027 → "2026-27". */
export function financialYear(date = new Date()) {
  const d = new Date(date);
  const start = d.getUTCMonth() >= 3 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}
