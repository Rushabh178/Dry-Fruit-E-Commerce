import PDFDocument from 'pdfkit';

function formatCurrency(amount, currency = 'INR') {
  const numeric = Number(amount || 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: currency || 'INR',
    maximumFractionDigits: 2
  }).format(numeric);
}

function buildInvoiceNumber(order) {
  const datePart = new Date(order.createdAt || Date.now()).toISOString().slice(0, 10).replace(/-/g, '');
  const suffix = String(order._id || '').slice(-6).toUpperCase();
  return `NG-${datePart}-${suffix}`;
}

function writeLabelValue(doc, label, value, x, y, valueX = x + 90) {
  doc.font('Helvetica-Bold').fontSize(10).text(label, x, y);
  doc.font('Helvetica').fontSize(10).text(value, valueX, y);
}

export async function generateInvoicePdf({ order, payment, user }) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    const chunks = [];

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const invoiceNumber = buildInvoiceNumber(order);
    const currency = order.currency || payment?.currency || 'INR';
    const issueDate = new Date(order.createdAt || Date.now()).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });

    doc.font('Helvetica-Bold').fontSize(24).fillColor('#6f4724').text('NutriGold', 50, 45);
    doc.font('Helvetica').fontSize(11).fillColor('#444444').text('Tax Invoice', 50, 76);

    doc.font('Helvetica-Bold').fontSize(10).fillColor('#111111').text('Invoice No', 360, 45);
    doc.font('Helvetica').fontSize(10).text(invoiceNumber, 440, 45);
    doc.font('Helvetica-Bold').fontSize(10).text('Issue Date', 360, 62);
    doc.font('Helvetica').fontSize(10).text(issueDate, 440, 62);
    doc.font('Helvetica-Bold').fontSize(10).text('Order ID', 360, 79);
    doc.font('Helvetica').fontSize(10).text(String(order._id), 440, 79, { width: 120 });

    doc.moveTo(50, 110).lineTo(545, 110).strokeColor('#d9c3a4').stroke();

    doc.font('Helvetica-Bold').fontSize(12).fillColor('#111111').text('Bill To', 50, 126);
    doc.font('Helvetica').fontSize(10).fillColor('#444444');
    doc.text(order.shippingAddress?.fullName || user?.name || 'Customer', 50, 146);
    doc.text(user?.email || '', 50, 161);
    doc.text(order.shippingAddress?.phone || '', 50, 176);
    doc.text(
      [
        order.shippingAddress?.street,
        order.shippingAddress?.landmark,
        order.shippingAddress?.city,
        order.shippingAddress?.state,
        order.shippingAddress?.pincode
      ].filter(Boolean).join(', '),
      50,
      191,
      { width: 240 }
    );

    doc.font('Helvetica-Bold').fontSize(12).fillColor('#111111').text('Payment Summary', 330, 126);
    writeLabelValue(doc, 'Status', payment?.status === 'captured' ? 'Paid' : order.paymentPending ? 'Pending' : 'Unknown', 330, 146, 410);
    writeLabelValue(doc, 'Method', payment?.razorpayPaymentId ? 'Razorpay' : 'Online', 330, 162, 410);
    writeLabelValue(doc, 'Currency', currency, 330, 178, 410);

    const tableTop = 250;
    const columns = { item: 50, qty: 310, unit: 370, total: 470 };
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#111111');
    doc.text('Item', columns.item, tableTop);
    doc.text('Qty', columns.qty, tableTop);
    doc.text('Unit Price', columns.unit, tableTop);
    doc.text('Line Total', columns.total, tableTop);
    doc.moveTo(50, tableTop + 15).lineTo(545, tableTop + 15).strokeColor('#d9c3a4').stroke();

    let y = tableTop + 26;
    for (const item of order.items || []) {
      const lineTotal = Number(item.quantity || 0) * Number(item.unitPrice || 0);
      doc.font('Helvetica').fontSize(10).fillColor('#444444');
      doc.text(item.name || `Product ${String(item.productId)}`, columns.item, y, { width: 240 });
      doc.text(String(item.quantity || 0), columns.qty, y);
      doc.text(formatCurrency(item.unitPrice || 0, currency), columns.unit, y, { width: 80, align: 'right' });
      doc.text(formatCurrency(lineTotal, currency), columns.total, y, { width: 75, align: 'right' });
      y += 24;
    }

    const summaryTop = Math.max(y + 20, 500);
    doc.moveTo(300, summaryTop).lineTo(545, summaryTop).strokeColor('#d9c3a4').stroke();
    writeLabelValue(doc, 'Subtotal', formatCurrency(order.subtotal || 0, currency), 330, summaryTop + 14, 440);
    writeLabelValue(doc, 'Delivery', formatCurrency(order.deliveryFee || 0, currency), 330, summaryTop + 32, 440);
    writeLabelValue(doc, 'Discount', `- ${formatCurrency(order.discount || 0, currency)}`, 330, summaryTop + 50, 440);
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#111111').text('Grand Total', 330, summaryTop + 72);
    doc.font('Helvetica-Bold').fontSize(11).text(formatCurrency(order.total || 0, currency), 440, summaryTop + 72, { width: 90, align: 'right' });

    doc.font('Helvetica').fontSize(9).fillColor('#666666').text(
      'This is a system-generated invoice from NutriGold. Keep it for your records.',
      50,
      760,
      { width: 495, align: 'center' }
    );

    doc.end();
  });
}

export function buildInvoiceFileName(order) {
  return `${buildInvoiceNumber(order)}.pdf`;
}
