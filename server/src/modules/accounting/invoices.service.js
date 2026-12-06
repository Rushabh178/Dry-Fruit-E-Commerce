// Customer tax invoices: one per paid order, numbered in an unbroken series per financial year,
// stored as a PDF in the finance folder, and never changed after they are issued.
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import Order from '../orders/orders.model.js';
import Payment from '../payments/payments.model.js';
import Product from '../products/products.model.js';
import User from '../users/users.model.js';
import { FinanceDocument, Invoice } from './accounting.models.js';
import { getSettings, loadBrand, nextSeq } from './accounting.service.js';
import { buildTaxInvoicePdf, readDocumentFile, saveDocument } from './documents.js';
import { computeInvoice, financialYear, normState } from './gst.math.js';

const httpError = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const validId = (v) => Boolean(v) && mongoose.Types.ObjectId.isValid(String(v));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const addressLine = (a = {}) => [a.street, a.landmark, a.city, a.state, a.pincode].filter(Boolean).join(', ');

let lastSync = 0;
let lastProblems = [];
let running = null;
export const resetInvoiceCache = () => {
  lastSync = 0;
  lastProblems = [];
  running = null;
};

/** Saves the PDF for an issued invoice (or reuses the one already saved). A missing file never loses the invoice. */
async function ensureDocument(invoice) {
  if (invoice.documentId) return invoice;
  try {
    const buffer = await buildTaxInvoicePdf({ invoice, brand: await loadBrand() });
    const safeNo = invoice.invoiceNo.replace(/[^A-Za-z0-9-]+/g, '-');
    const doc = await saveDocument({
      buffer,
      mimeType: 'application/pdf',
      fileName: `${safeNo}.pdf`,
      kind: 'customer_invoice',
      title: `Invoice ${invoice.invoiceNo}`,
      generated: true,
      linkedType: 'order',
      linkedId: invoice.orderId
    });
    const set = await Invoice.findOneAndUpdate({ _id: invoice._id, documentId: null }, { $set: { documentId: doc._id } }, { new: true }).lean();
    return set || (await Invoice.findById(invoice._id).lean());
  } catch (error) {
    console.error('Invoice file could not be saved:', error?.message);
    return invoice;
  }
}

/** Waits (briefly) for another request that is numbering the same invoice. */
async function waitForNumber(orderId) {
  for (let i = 0; i < 30; i += 1) {
    const row = await Invoice.findOne({ orderId }).lean();
    if (row?.invoiceNo) return row;
    await sleep(100);
  }
  throw httpError('The invoice is being prepared. Try again in a moment.', 409);
}

/**
 * Issues the invoice for a paid order, once. Safe to call any number of times and from several places at once:
 * the same order always gets the same invoice, and a number is only used if the invoice is really written.
 */
export async function issueInvoice(orderId) {
  if (!validId(orderId)) throw httpError('Invalid order id.');
  const existing = await Invoice.findOne({ orderId }).lean();
  if (existing?.invoiceNo) return ensureDocument(existing);

  const order = await Order.findById(orderId).lean();
  if (!order) throw httpError('Order not found.', 404);
  if (order.orderStatus === 'Cancelled') throw httpError('A cancelled order has no invoice.', 409);
  const payment = await Payment.findOne({ orderId: order._id, status: 'captured' }).sort({ createdAt: -1 }).lean();
  if (!payment) throw httpError('The invoice is available once the payment is complete.', 409);

  const settings = await getSettings();
  const registered = Boolean(settings.gstin);
  if (registered && !settings.state) {
    throw httpError('Set your state under Finance → Business settings, so GST can be split correctly on invoices.', 409);
  }

  // Take the order: create the placeholder (the unique orderId lets only one request do this).
  let row = existing;
  if (!row) {
    try {
      row = (await Invoice.create({ orderId: order._id, paymentId: payment._id, userId: order.userId, claim: randomUUID() })).toObject();
    } catch (error) {
      if (error?.code !== 11000) throw error;
      return waitForNumber(order._id);
    }
  } else if (Date.now() - new Date(row.updatedAt || 0).getTime() < 60000) {
    return waitForNumber(order._id); // someone is on it right now
  }
  const token = randomUUID();
  const won = await Invoice.findOneAndUpdate({ _id: row._id, claim: row.claim }, { $set: { claim: token } }, { new: true }).lean();
  if (!won) return waitForNumber(order._id);

  const owner = await User.findById(order.userId).select('name email').lean();
  const ids = [...new Set((order.items || []).map((i) => String(i.productId)))].filter(validId);
  const products = new Map((await Product.find({ _id: { $in: ids } }).select('name gstRate hsnCode').lean()).map((p) => [String(p._id), p]));
  const items = (order.items || []).map((i) => {
    const p = products.get(String(i.productId));
    return {
      name: `${p?.name || 'Product'}${i.variantWeight ? ` (${i.variantWeight})` : ''}`,
      hsn: p?.hsnCode || '',
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      gstRate: p?.gstRate ?? null
    };
  });
  const buyerState = order.shippingAddress?.state || '';
  const interState = registered && normState(buyerState) !== normState(settings.state);
  const figures = computeInvoice({
    items,
    deliveryFee: order.deliveryFee,
    discount: order.discount,
    total: order.total,
    defaultRate: settings.defaultGstRate,
    registered,
    interState
  });

  const issuedAt = new Date();
  const fy = financialYear(issuedAt);
  const seq = await nextSeq(`invoice:${fy}`);
  const invoiceNo = `${settings.invoicePrefix}/${fy}/${String(seq).padStart(5, '0')}`;
  const issued = await Invoice.findOneAndUpdate(
    { _id: row._id, claim: token },
    {
      $set: {
        invoiceNo,
        fy,
        seq,
        issuedAt,
        taxInvoice: registered,
        interState,
        placeOfSupply: buyerState,
        seller: {
          name: settings.companyName,
          legalName: settings.legalName || settings.companyName,
          gstin: settings.gstin,
          pan: settings.pan,
          fssai: settings.fssaiNumber,
          address: settings.address,
          state: settings.state,
          phone: settings.phone,
          email: settings.email
        },
        buyer: {
          name: order.shippingAddress?.fullName || owner?.name || 'Customer',
          email: owner?.email || '',
          phone: order.shippingAddress?.phone || '',
          address: addressLine(order.shippingAddress),
          state: buyerState
        },
        items: figures.lines,
        taxable: figures.taxable,
        cgst: figures.cgst,
        sgst: figures.sgst,
        igst: figures.igst,
        total: figures.total,
        terms: settings.invoiceTerms
      }
    },
    { new: true }
  ).lean();
  if (!issued) return waitForNumber(order._id);
  return ensureDocument(issued);
}

/** The PDF bytes for an issued invoice; rebuilt from the saved figures if the stored file is gone. */
export async function readInvoiceFile(invoice) {
  const fileName = `${String(invoice.invoiceNo).replace(/[^A-Za-z0-9-]+/g, '-')}.pdf`;
  if (invoice.documentId && validId(invoice.documentId)) {
    const doc = await FinanceDocument.findById(invoice.documentId).lean();
    if (doc) {
      try {
        return { buffer: await readDocumentFile(doc), fileName, mimeType: 'application/pdf' };
      } catch (error) {
        console.error('Stored invoice file unreadable, rebuilding:', error?.message);
      }
    }
  }
  return { buffer: await buildTaxInvoicePdf({ invoice, brand: await loadBrand() }), fileName, mimeType: 'application/pdf' };
}

/** Issues invoices for paid orders that do not have one yet. Throttled; a failure never blocks the page that asked. */
export async function syncInvoices({ force = false } = {}) {
  if (!force && Date.now() - lastSync < 4000) return { issued: 0, problems: lastProblems };
  if (running) return running;
  running = (async () => {
    const issuedNow = [];
    const problems = [];
    try {
      const [payments, invoices] = await Promise.all([Payment.find({ status: 'captured' }).sort({ createdAt: 1 }).lean(), Invoice.find({}).select('orderId invoiceNo').lean()]);
      const done = new Set(invoices.filter((i) => i.invoiceNo).map((i) => String(i.orderId)));
      const todo = payments.filter((p) => p.orderId && !done.has(String(p.orderId))).slice(0, 100);
      const orders = new Map((await Order.find({ _id: { $in: todo.map((p) => p.orderId) } }).select('orderStatus').lean()).map((o) => [String(o._id), o]));
      for (const p of todo) {
        const order = orders.get(String(p.orderId));
        if (!order || order.orderStatus === 'Cancelled') continue;
        try {
          await issueInvoice(p.orderId);
          issuedNow.push(String(p.orderId));
        } catch (error) {
          problems.push({ orderId: String(p.orderId), reason: error.message });
        }
      }
    } catch (error) {
      console.error('Invoice sync failed:', error?.message);
    } finally {
      lastSync = Date.now();
      lastProblems = problems;
      running = null;
    }
    return { issued: issuedNow.length, problems };
  })();
  return running;
}

const inRange = (date, from, to) => (!from || date >= from) && (!to || date <= to);

async function filteredInvoices({ q = '', from, to } = {}) {
  const f = from ? new Date(`${String(from).slice(0, 10)}T00:00:00.000Z`) : null;
  const t = to ? new Date(`${String(to).slice(0, 10)}T23:59:59.999Z`) : null;
  const needle = String(q || '').trim().toLowerCase();
  const all = await Invoice.find({}).sort({ issuedAt: -1 }).lean();
  return all.filter((i) => i.invoiceNo && inRange(new Date(i.issuedAt), f, t) && (!needle || `${i.invoiceNo} ${i.buyer?.name} ${i.buyer?.email} ${i.orderId}`.toLowerCase().includes(needle)));
}

export async function listInvoices({ q, from, to, page = 1, limit = 25 } = {}) {
  await syncInvoices();
  const rows = await filteredInvoices({ q, from, to });
  const sum = (key) => Math.round(rows.reduce((s, r) => s + Math.round((r[key] || 0) * 100), 0)) / 100;
  const size = Math.min(100, Math.max(1, Number(limit) || 25));
  const current = Math.max(1, Number(page) || 1);
  const slice = rows.slice((current - 1) * size, current * size);
  const orders = new Map((await Order.find({ _id: { $in: slice.map((r) => r.orderId) } }).select('orderStatus').lean()).map((o) => [String(o._id), o.orderStatus]));
  return {
    total: rows.length,
    page: current,
    pageSize: size,
    totals: { taxable: sum('taxable'), cgst: sum('cgst'), sgst: sum('sgst'), igst: sum('igst'), total: sum('total') },
    problems: lastProblems,
    rows: slice.map((r) => ({
      _id: r._id,
      invoiceNo: r.invoiceNo,
      issuedAt: r.issuedAt,
      orderId: r.orderId,
      orderStatus: orders.get(String(r.orderId)) || '',
      buyerName: r.buyer?.name || '',
      buyerState: r.buyer?.state || '',
      taxInvoice: r.taxInvoice,
      interState: r.interState,
      taxable: r.taxable,
      cgst: r.cgst,
      sgst: r.sgst,
      igst: r.igst,
      total: r.total,
      hasFile: Boolean(r.documentId)
    }))
  };
}

export async function invoiceFileById(id) {
  if (!validId(id)) throw httpError('Invalid invoice id.');
  const invoice = await Invoice.findById(id).lean();
  if (!invoice?.invoiceNo) throw httpError('Invoice not found.', 404);
  return readInvoiceFile(await ensureDocument(invoice));
}

const cell = (v) => {
  if (typeof v === 'number') return String(v);
  let t = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
  return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};

/** A GST sales register: one row per invoice, ready for the accountant. */
export async function exportInvoicesCsv({ q, from, to } = {}) {
  const rows = await filteredInvoices({ q, from, to });
  const head = ['Invoice no', 'Date', 'Order', 'Customer', 'Place of supply', 'Tax invoice', 'Taxable value', 'CGST', 'SGST', 'IGST', 'Invoice total'];
  const lines = [head.map(cell).join(',')];
  for (const r of rows) {
    lines.push(
      [r.invoiceNo, new Date(r.issuedAt).toISOString().slice(0, 10), String(r.orderId), r.buyer?.name, r.buyer?.state, r.taxInvoice ? 'Yes' : 'No (not GST registered)', r.taxable, r.cgst, r.sgst, r.igst, r.total]
        .map(cell)
        .join(',')
    );
  }
  return `﻿${lines.join('\r\n')}\r\n`;
}

const invoiceService = { issueInvoice, readInvoiceFile, syncInvoices, listInvoices, invoiceFileById, exportInvoicesCsv };
export default invoiceService;
