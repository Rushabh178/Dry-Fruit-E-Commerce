/**
 * Customers never see stock numbers — except when the admin switched "Show only N left" on
 * for that product and the stock has dropped to the chosen level. Returns '' when nothing should show.
 */
export function scarcityMessage(product, stock) {
  const left = Number(stock);
  if (!product?.showStock || !Number.isFinite(left) || left < 1) return '';
  const below = Math.max(1, Number(product.showStockBelow) || 10);
  if (left > below) return '';
  return left === 1 ? 'Only 1 left — order soon!' : `Only ${left} left — order soon!`;
}
