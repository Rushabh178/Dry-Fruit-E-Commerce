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

export async function sendOtpEmail({ to, otp }) {
  let transporter = createTransport();

  if (!transporter) {
    // Create a temporary Ethereal account for dev preview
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

    const info = await transporter.sendMail({
      from: `"NutriGold" <${testAccount.user}>`,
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

    console.log('[OTP Email – DEV] Preview URL:', nodemailer.getTestMessageUrl(info));
    return;
  }

  await transporter.sendMail({
    from: env.smtpFrom || `"NutriGold" <${env.smtpUser}>`,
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
