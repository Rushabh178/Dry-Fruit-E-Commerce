import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';
import { getPrivateObject, isS3Configured, putPrivateObject } from '../../utils/s3.js';
import { FinanceDocument } from './accounting.models.js';

/**
 * ONE folder for every finance document (generated POs and vouchers, uploaded invoices and receipts).
 *  - With S3_BUCKET set: the "finance-documents/" prefix of the bucket. It is not part of the public "s3/" prefix,
 *    so the files are private and only readable through the permission-checked download route.
 *  - Otherwise: server/private/finance-documents/ (not served statically, unlike /uploads).
 */
export const FOLDER = 'finance-documents';
const DEFAULT_LOCAL_DIR = fileURLToPath(new URL(`../../../private/${FOLDER}`, import.meta.url));

// FINANCE_DOCS_DIR lets tests (or an unusual deployment) point the local folder somewhere else.
const localDir = () => process.env.FINANCE_DOCS_DIR || DEFAULT_LOCAL_DIR;

export const ALLOWED_UPLOAD_TYPES = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp'
};

const safeName = (name) =>
  String(name || 'file')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+/, '')
    .slice(0, 80) || 'file';

async function put({ buffer, mimeType, fileName }) {
  const stored = `${randomUUID()}-${safeName(fileName)}`;
  if (isS3Configured()) {
    const key = `${FOLDER}/${stored}`;
    await putPrivateObject({ key, buffer, mimetype: mimeType });
    return { storage: 's3', storageKey: key };
  }
  await mkdir(localDir(), { recursive: true });
  await writeFile(path.join(localDir(), stored), buffer);
  return { storage: 'local', storageKey: stored };
}

export async function readDocumentFile(doc) {
  if (doc.storage === 's3') return getPrivateObject(doc.storageKey);
  // storageKey is always a bare generated name; refuse anything that tries to leave the folder.
  const name = path.basename(doc.storageKey);
  if (name !== doc.storageKey) throw Object.assign(new Error('Invalid file.'), { statusCode: 400 });
  return readFile(path.join(localDir(), name));
}

export async function saveDocument({ buffer, mimeType, fileName, kind, title, generated = false, linkedType = '', linkedId = '', userId = null }) {
  const place = await put({ buffer, mimeType, fileName });
  return FinanceDocument.create({
    kind,
    title,
    fileName: safeName(fileName),
    mimeType,
    size: buffer.length,
    ...place,
    generated,
    linkedType,
    linkedId: String(linkedId || ''),
    createdBy: userId || null
  });
}

// ── PDF generation ───────────────────────────────────────────────────────────
const inr = (v) => `Rs. ${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const day = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-');

export function render(draw) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    draw(doc);
    doc.end();
  });
}

/**
 * Letterhead: the company logo (PNG or JPEG) with the company name beside it. Without a logo the name is
 * printed as a wordmark. A broken image file must never stop a document from being produced.
 */
export function header(doc, title, rightLines, brand = {}) {
  const name = brand.name || 'NutriGold';
  let textX = 50;
  if (brand.logo) {
    try {
      doc.image(brand.logo, 50, 40, { fit: [56, 56] });
      textX = 116;
    } catch {
      textX = 50; // unreadable logo → fall back to the wordmark
    }
  }
  doc.font('Helvetica-Bold').fontSize(20).fillColor('#6f4724').text(name, textX, 45, { width: 235, lineBreak: false });
  doc.font('Helvetica').fontSize(11).fillColor('#444').text(title, textX, 74);
  doc.font('Helvetica').fontSize(10).fillColor('#111');
  rightLines.forEach(([k, v], i) => {
    doc.font('Helvetica-Bold').text(k, 360, 45 + i * 16);
    doc.font('Helvetica').text(String(v), 440, 45 + i * 16, { width: 110 });
  });
  doc.moveTo(50, 110).lineTo(545, 110).strokeColor('#d9c3a4').stroke();
}

export function buildPurchaseOrderPdf({ po, vendor, brand }) {
  return render((doc) => {
    header(doc, 'Purchase Order', [['PO No', po.poNumber], ['Date', day(po.orderDate)], ['Expected', day(po.expectedDate)]], brand);
    doc.font('Helvetica-Bold').fontSize(12).fillColor('#111').text('Vendor', 50, 126);
    doc.font('Helvetica').fontSize(10).fillColor('#444');
    doc.text(vendor?.name || '-', 50, 144);
    [vendor?.contact, vendor?.phone, vendor?.email, vendor?.gstin ? `GSTIN ${vendor.gstin}` : '', vendor?.address]
      .filter(Boolean)
      .forEach((line) => doc.text(line));

    let y = 230;
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#111');
    doc.text('Item', 50, y).text('Qty', 330, y, { width: 50, align: 'right' }).text('Rate', 390, y, { width: 70, align: 'right' }).text('Amount', 470, y, { width: 75, align: 'right' });
    doc.moveTo(50, y + 14).lineTo(545, y + 14).strokeColor('#d9c3a4').stroke();
    y += 22;
    doc.font('Helvetica').fillColor('#222');
    for (const item of po.items) {
      if (y > 740) {
        doc.addPage();
        y = 60;
      }
      doc.text(item.description, 50, y, { width: 270 });
      doc.text(`${item.quantity} ${item.unit || ''}`.trim(), 330, y, { width: 50, align: 'right' });
      doc.text(inr(item.unitCost), 390, y, { width: 70, align: 'right' });
      doc.text(inr(item.quantity * item.unitCost), 470, y, { width: 75, align: 'right' });
      y += 20;
    }
    doc.moveTo(50, y + 4).lineTo(545, y + 4).strokeColor('#d9c3a4').stroke();
    doc.font('Helvetica-Bold').fontSize(12).text(`Total  ${inr(po.total)}`, 50, y + 14, { width: 495, align: 'right' });
    if (po.notes) doc.font('Helvetica').fontSize(10).fillColor('#444').text(`Notes: ${po.notes}`, 50, y + 50, { width: 495 });
    doc.fontSize(9).fillColor('#888').text('Authorised signatory: ______________________', 50, 770, { lineBreak: false });
  });
}

export function buildBillPdf({ bill, vendor, po, brand }) {
  return render((doc) => {
    header(doc, 'Vendor Bill', [['Bill No', bill.billNumber], ['Bill date', day(bill.billDate)], ['Due', day(bill.dueDate)]], brand);
    doc.font('Helvetica-Bold').fontSize(12).fillColor('#111').text('Vendor', 50, 126);
    doc.font('Helvetica').fontSize(10).fillColor('#444');
    doc.text(vendor?.name || '-', 50, 144);
    [vendor?.contact, vendor?.phone, vendor?.email, vendor?.gstin ? `GSTIN ${vendor.gstin}` : '', vendor?.address].filter(Boolean).forEach((line) => doc.text(line));
    doc.font('Helvetica').fontSize(10).fillColor('#444');
    doc.text(`Vendor invoice no: ${bill.vendorInvoiceNo || '-'}`, 360, 126, { width: 185 });
    if (po?.poNumber) doc.text(`Purchase order: ${po.poNumber}`, 360, 142, { width: 185 });

    let y = 230;
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#111');
    doc.text('Item', 50, y).text('Qty', 330, y, { width: 50, align: 'right' }).text('Rate', 390, y, { width: 70, align: 'right' }).text('Amount', 470, y, { width: 75, align: 'right' });
    doc.moveTo(50, y + 14).lineTo(545, y + 14).strokeColor('#d9c3a4').stroke();
    y += 22;
    doc.font('Helvetica').fillColor('#222');
    for (const line of bill.lines) {
      if (y > 740) {
        doc.addPage();
        y = 60;
      }
      doc.text(line.description, 50, y, { width: 270 });
      doc.text(String(line.quantity), 330, y, { width: 50, align: 'right' });
      doc.text(inr(line.unitCost), 390, y, { width: 70, align: 'right' });
      doc.text(inr(line.quantity * line.unitCost), 470, y, { width: 75, align: 'right' });
      y += 20;
    }
    doc.moveTo(50, y + 4).lineTo(545, y + 4).strokeColor('#d9c3a4').stroke();
    doc.font('Helvetica-Bold').fontSize(12).text(`Total payable  ${inr(bill.total)}`, 50, y + 14, { width: 495, align: 'right' });
    if (bill.notes) doc.font('Helvetica').fontSize(10).fillColor('#444').text(`Notes: ${bill.notes}`, 50, y + 50, { width: 495 });
    doc.fontSize(9).fillColor('#888').text('Internal record of the amount owed. Attach the vendor’s own invoice under Documents.', 50, 770, { lineBreak: false });
  });
}

/** Customer invoice: built only from the stored snapshot, so a reprint is always identical to the original. */
export function buildTaxInvoicePdf({ invoice, brand }) {
  return render((doc) => {
    const s = invoice.seller || {};
    const b = invoice.buyer || {};
    header(doc, invoice.taxInvoice ? 'Tax Invoice' : 'Invoice', [['Invoice No', invoice.invoiceNo], ['Date', day(invoice.issuedAt)], ['Order', String(invoice.orderId).slice(-8).toUpperCase()]], brand);

    doc.font('Helvetica-Bold').fontSize(10).fillColor('#111').text('Sold by', 50, 122);
    doc.font('Helvetica').fontSize(9).fillColor('#444');
    [s.legalName || s.name, s.address, s.state, s.gstin ? `GSTIN: ${s.gstin}` : '', s.pan ? `PAN: ${s.pan}` : '', s.fssai ? `FSSAI Lic. No: ${s.fssai}` : '']
      .filter(Boolean)
      .forEach((line) => doc.text(line, { width: 240 }));
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#111').text('Billed to', 320, 122);
    doc.font('Helvetica').fontSize(9).fillColor('#444');
    [b.name, b.phone, b.email, b.address, b.state ? `Place of supply: ${invoice.placeOfSupply || b.state}` : '']
      .filter(Boolean)
      .forEach((line) => doc.text(line, 320, doc.y, { width: 225 }));

    const cols = [
      ['Item', 50, 128, 'left'],
      ['HSN', 178, 42, 'left'],
      ['Qty', 220, 26, 'right'],
      ['Price', 246, 52, 'right'],
      ['Taxable', 298, 58, 'right'],
      ['GST', 356, 30, 'right'],
      ['Tax', 386, 56, 'right'],
      ['Total', 442, 103, 'right']
    ];
    let y = Math.max(doc.y + 18, 270);
    const head = () => {
      doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#111');
      cols.forEach(([label, x, w, align]) => doc.text(label, x, y, { width: w - 4, align, lineBreak: false }));
      doc.moveTo(50, y + 13).lineTo(545, y + 13).strokeColor('#d9c3a4').stroke();
      y += 20;
    };
    head();
    doc.font('Helvetica').fontSize(8.5).fillColor('#222');
    for (const it of invoice.items) {
      if (y > 700) {
        doc.addPage();
        y = 60;
        head();
        doc.font('Helvetica').fontSize(8.5).fillColor('#222');
      }
      const tax = (it.cgst || 0) + (it.sgst || 0) + (it.igst || 0);
      const cells = [it.name, it.hsn || '-', String(it.quantity), inr(it.unitPrice), inr(it.taxable), invoice.taxInvoice ? `${it.gstRate}%` : '-', invoice.taxInvoice ? inr(tax) : '-', inr(it.total)];
      cols.forEach(([, x, w, align], i) => doc.text(cells[i], x, y, { width: w - 4, align, lineBreak: false, ellipsis: true }));
      y += 18;
    }
    doc.moveTo(50, y + 2).lineTo(545, y + 2).strokeColor('#d9c3a4').stroke();
    y += 12;
    const row = (label, value, bold = false) => {
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 11 : 9.5).fillColor('#111');
      doc.text(label, 330, y, { width: 110, lineBreak: false }).text(value, 440, y, { width: 105, align: 'right', lineBreak: false });
      y += bold ? 20 : 15;
    };
    if (invoice.subtotal) {
      row('Items', inr(invoice.subtotal));
      if (invoice.discount) row(`Less: discount${invoice.couponCode ? ` (${invoice.couponCode})` : ''}`, `- ${inr(invoice.discount)}`);
      if (invoice.deliveryFee) row('Delivery', inr(invoice.deliveryFee));
      doc.moveTo(330, y - 3).lineTo(545, y - 3).strokeColor('#d9c3a4').stroke();
      y += 3;
    }
    row('Taxable value', inr(invoice.taxable));
    if (invoice.taxInvoice) {
      if (invoice.interState) row('IGST', inr(invoice.igst));
      else {
        row('CGST', inr(invoice.cgst));
        row('SGST', inr(invoice.sgst));
      }
    }
    row('Total (incl. GST)', inr(invoice.total), true);
    doc.font('Helvetica').fontSize(8.5).fillColor('#666');
    doc.text(invoice.taxInvoice ? 'Prices include GST. Amount paid online.' : 'Amount paid online. The seller is not registered for GST.', 50, y + 6, { width: 270 });
    if (invoice.terms) doc.text(invoice.terms, 50, Math.min(y + 40, 700), { width: 495 });
    doc.fontSize(8).fillColor('#999').text('This is a computer-generated invoice and needs no signature.', 50, 760, { width: 495, align: 'center', lineBreak: false });
  });
}

const monthLabel = (month) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export function buildPayslipPdf({ payslip, brand }) {
  return render((doc) => {
    header(doc, 'Salary Slip', [['Month', monthLabel(payslip.month)], ['Slip', String(payslip._id).slice(-6).toUpperCase()]], brand);
    doc.font('Helvetica-Bold').fontSize(12).fillColor('#111').text('Employee', 50, 126);
    doc.font('Helvetica').fontSize(10).fillColor('#444').text(payslip.employeeName, 50, 144);
    if (payslip.designation) doc.text(payslip.designation, 50, 158);
    const rows = [
      ['Gross earnings', inr(payslip.gross)],
      ['Deductions (PF / ESI / TDS etc.)', inr(payslip.deductions)],
      ['Net pay', inr(payslip.net), true],
      ['Status', payslip.status === 'paid' ? `Paid on ${day(payslip.paidAt)} by ${payslip.payMethod === 'cash' ? 'cash' : 'bank transfer'}` : 'To be paid'],
      ['Reference', payslip.payReference || '-'],
      ['Note', payslip.note || '-']
    ];
    let y = 210;
    rows.forEach(([k, v, bold]) => {
      doc.font('Helvetica-Bold').fontSize(10).fillColor('#111').text(k, 50, y, { width: 200, lineBreak: false });
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 12 : 10).text(String(v), 260, y, { width: 285, lineBreak: false, ellipsis: true });
      y += bold ? 26 : 20;
    });
    doc.fontSize(8).fillColor('#999').text('This is a computer-generated salary slip and needs no signature.', 50, 760, { width: 495, align: 'center', lineBreak: false });
  });
}

export function buildVoucherPdf({ bill, vendor, payment, number, brand }) {
  return render((doc) => {
    header(doc, 'Payment Voucher', [['Voucher', number], [payment.method === 'cheque' ? 'Cheque date' : 'Date', day(payment.date)], ['Bill', bill.billNumber]], brand);
    doc.font('Helvetica-Bold').fontSize(12).fillColor('#111').text('Paid to', 50, 126);
    doc.font('Helvetica').fontSize(10).fillColor('#444').text(payment.payee || vendor?.name || '-', 50, 144);
    const rows = [
      ['Vendor invoice no', bill.vendorInvoiceNo || '-'],
      ['Bill total', inr(bill.total)],
      ['This payment', inr(payment.amount)],
      ['Paid so far', inr(bill.paid)],
      ['Balance due', inr(Math.max(0, bill.total - bill.paid))],
      ['Method', { cheque: 'Cheque', bank: 'Bank transfer', upi: 'UPI', card: 'Card', cash: 'Cash' }[payment.method] || payment.method],
      [payment.method === 'cheque' ? 'Cheque no.' : 'Reference', payment.reference || '-'],
      ['Post month', payment.postMonth || '-']
    ];
    let y = 200;
    rows.forEach(([k, v]) => {
      doc.font('Helvetica-Bold').fontSize(10).fillColor('#111').text(k, 50, y);
      doc.font('Helvetica').text(String(v), 220, y);
      y += 20;
    });
    doc.fontSize(9).fillColor('#888').text('Received by: ______________________', 50, 770, { lineBreak: false });
  });
}
