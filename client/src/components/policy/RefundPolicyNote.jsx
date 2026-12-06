/** Store policy shown at checkout and on order pages. Keep the wording in one place. */
export const CANCEL_REASONS = [
  { value: 'changed_mind', label: 'Changed my mind' },
  { value: 'ordered_by_mistake', label: 'Ordered by mistake' },
  { value: 'better_price', label: 'Found a better price' },
  { value: 'delivery_slow', label: 'Delivery will take too long' },
  { value: 'other', label: 'Other' }
];

export default function RefundPolicyNote({ className = '' }) {
  return (
    <div className={`rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900 ${className}`}>
      <p className="font-semibold">Cancellation, refund &amp; exchange policy</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-4">
        <li>You can cancel an order for a <strong>full refund</strong> until it is packed.</li>
        <li>Once an order is packed or shipped there is <strong>no cancellation, refund or exchange</strong> (food items cannot be returned).</li>
        <li>Refunds go back to your original payment method in about 5–7 business days.</li>
        <li>If we cannot deliver (for example nobody is available at the address), the store reviews the refund.</li>
      </ul>
    </div>
  );
}
