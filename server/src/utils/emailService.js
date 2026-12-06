import nodemailer from 'nodemailer';
import env from '../config/env.js';

function createTransport() {
  if (!env.smtpUser || !env.smtpPass) {
    // Fallback: Ethereal (fake SMTP) – messages visible at ethereal.email. Good for dev.
    return null;
  }

  return nodemailer.createTransport({
    host: env.smtpHost || 'smtp.gmail.com',
    port: Number(env.smtpPort) || 587,
    secure: Number(env.smtpPort) === 465,
    auth: {
      user: env.smtpUser,
      pass: env.smtpPass
    }
  });
}

async function sendMailWithFallback({ to, subject, text, html, attachments = [] }) {
  let transporter = createTransport();
  let fromAddress = env.smtpFrom || `"NutriGold" <${env.smtpUser}>`;

  if (!transporter) {
    const testAccount = await nodemailer.createTestAccount();
    transporter = nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      secure: false,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass
      }
    });
    fromAddress = `"NutriGold" <${testAccount.user}>`;
  }

  const info = await transporter.sendMail({
    from: fromAddress,
    to,
    subject,
    text,
    html,
    attachments
  });

  const previewUrl = nodemailer.getTestMessageUrl(info);
  if (previewUrl) {
    console.log('[Email – DEV] Preview URL:', previewUrl);
  }
}

export async function sendOtpEmail({ to, otp }) {
  await sendMailWithFallback({
    to,
    subject: 'Your password reset OTP – NutriGold',
    text: `Your OTP is: ${otp}\n\nThis code expires in 15 minutes. Do not share it with anyone.`,
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px">
        <h2 style="color:#6f4724">NutriGold – Password Reset</h2>
        <p style="font-size:15px;color:#444">Use the OTP below to reset your password. It expires in <strong>15 minutes</strong>.</p>
        <div style="font-size:36px;font-weight:700;letter-spacing:12px;color:#6f4724;padding:16px 0">${otp}</div>
        <p style="font-size:13px;color:#888">If you did not request a password reset, please ignore this email.</p>
      </div>
    `
  });
}

export async function sendOrderConfirmationEmail({ to, customerName, order, invoiceBuffer, invoiceFileName }) {
  if (!to) return;

  const orderRef = String(order._id).slice(-8).toUpperCase();
  await sendMailWithFallback({
    to,
    subject: `Order Confirmed #${orderRef} – NutriGold`,
    text:
      `Hi ${customerName || 'Customer'},\n\n` +
      `Your NutriGold order #${orderRef} has been confirmed.\n` +
      `Order total: ${Number(order.total || 0).toFixed(2)} ${order.currency || 'INR'}\n\n` +
      'Your invoice is attached to this email.\n\nThank you for shopping with NutriGold.',
    html: `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#333">
        <h2 style="color:#6f4724;margin-bottom:12px">Your order is confirmed</h2>
        <p>Hi <strong>${customerName || 'Customer'}</strong>,</p>
        <p>Your NutriGold order <strong>#${orderRef}</strong> has been confirmed and payment has been received.</p>
        <p><strong>Total:</strong> ${Number(order.total || 0).toLocaleString('en-IN', { style: 'currency', currency: order.currency || 'INR' })}</p>
        <p>Your invoice is attached to this email.</p>
      </div>
    `,
    attachments: invoiceBuffer
      ? [{ filename: invoiceFileName || `invoice-${orderRef}.pdf`, content: invoiceBuffer }]
      : []
  });
}

export async function sendDeliveryOtpEmail({ to, customerName, order, otp }) {
  if (!to) return;

  const orderRef = String(order._id).slice(-8).toUpperCase();
  await sendMailWithFallback({
    to,
    subject: `Your order #${orderRef} is out for delivery – NutriGold`,
    text:
      `Hi ${customerName || 'Customer'},

` +
      `Your NutriGold order #${orderRef} is out for delivery.
` +
      `Delivery code: ${otp}

` +
      'Share this code with the delivery person only when you have received your order.',
    html: `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#333">
        <h2 style="color:#6f4724;margin-bottom:12px">Your order is out for delivery</h2>
        <p>Hi <strong>${customerName || 'Customer'}</strong>,</p>
        <p>Your NutriGold order <strong>#${orderRef}</strong> is on its way.</p>
        <p>Your delivery code:</p>
        <div style="font-size:36px;font-weight:700;letter-spacing:12px;color:#6f4724;padding:8px 0">${otp}</div>
        <p style="font-size:13px;color:#888">Tell this code to the delivery person <strong>only after</strong> you have received your order. It is also shown on your order tracking page.</p>
      </div>
    `
  });
}

export async function sendOrderStatusEmail({ to, customerName, order, previousStatus }) {
  if (!to) return;

  const orderRef = String(order._id).slice(-8).toUpperCase();
  const currentStatus = order.orderStatus;

  await sendMailWithFallback({
    to,
    subject: `Order Update #${orderRef} – ${currentStatus}`,
    text:
      `Hi ${customerName || 'Customer'},\n\n` +
      `Your NutriGold order #${orderRef} is now ${currentStatus}.` +
      (previousStatus ? ` Previous status: ${previousStatus}.` : '') +
      '\n\nThank you for shopping with NutriGold.',
    html: `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#333">
        <h2 style="color:#6f4724;margin-bottom:12px">Order status updated</h2>
        <p>Hi <strong>${customerName || 'Customer'}</strong>,</p>
        <p>Your NutriGold order <strong>#${orderRef}</strong> is now <strong>${currentStatus}</strong>.</p>
        ${previousStatus ? `<p>Previous status: ${previousStatus}</p>` : ''}
      </div>
    `
  });
}
