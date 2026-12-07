// GST for one order. Checkout, the invoice and the ledger all use this, so the three always agree.
// Prices include GST: the tax is carved out of what the customer pays, after product discount and coupon.
import mongoose from 'mongoose';
import Product from '../products/products.model.js';
import { computeInvoice, normState } from './gst.math.js';

const validId = (v) => Boolean(v) && mongoose.Types.ObjectId.isValid(String(v));

/**
 * The order's lines with the GST rate that applies to each:
 * the rate saved on the order, else the product's own rate, else (null) the store default.
 */
export async function orderLines(order) {
  const ids = [...new Set((order.items || []).map((i) => String(i.productId)))].filter(validId);
  const rows = ids.length ? await Product.find({ _id: { $in: ids } }).select('name gstRate hsnCode').lean() : [];
  const products = new Map(rows.map((p) => [String(p._id), p]));
  return (order.items || []).map((i) => {
    const p = products.get(String(i.productId));
    return {
      name: `${p?.name || 'Product'}${i.variantWeight ? ` (${i.variantWeight})` : ''}`,
      hsn: p?.hsnCode || '',
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      gstRate: i.gstRate ?? p?.gstRate ?? null
    };
  });
}

/** Lines and totals for an order. What was decided when it was placed (order.tax) wins over today's settings. */
export async function orderFigures(order, settings) {
  const saved = order.tax || null;
  const registered = saved ? Boolean(saved.registered) : Boolean(settings.gstin);
  const buyerState = order.shippingAddress?.state || '';
  const interState = saved
    ? Boolean(saved.interState)
    : registered && Boolean(settings.state) && Boolean(buyerState) && normState(buyerState) !== normState(settings.state);
  const figures = computeInvoice({
    items: await orderLines(order),
    deliveryFee: order.deliveryFee,
    discount: order.discount,
    total: order.total,
    defaultRate: settings.defaultGstRate,
    registered,
    interState
  });
  return { registered, interState, ...figures };
}

export const taxSummary = ({ registered, interState, taxable, cgst, sgst, igst }) => ({ registered, interState, taxable, cgst, sgst, igst });
