import nodemailer from 'nodemailer';

function getTransport() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    throw new Error('Email not configured. Set SMTP_HOST, SMTP_USER, SMTP_PASS in environment variables.');
  }
  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: parseInt(SMTP_PORT || '587'),
    secure: parseInt(SMTP_PORT || '587') === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
}

export async function sendOtpEmail(toEmail, otp) {
  const from = process.env.SMTP_FROM || process.env.SMTP_USER;
  const transport = getTransport();
  await transport.sendMail({
    from: `"EduSync Manager" <${from}>`,
    to: toEmail,
    subject: `Your login code: ${otp}`,
    text: `Your one-time login code is: ${otp}\n\nThis code expires in 10 minutes. Do not share it with anyone.`,
    html: `
      <div style="font-family:sans-serif;max-width:400px;margin:0 auto;padding:32px">
        <h2 style="color:#0A2240;margin-bottom:8px">EduSync Manager</h2>
        <p style="color:#555;font-size:14px;margin-bottom:24px">Your one-time login code:</p>
        <div style="background:#f4f6f9;border-radius:12px;padding:24px;text-align:center;margin-bottom:24px">
          <span style="font-size:36px;font-weight:800;letter-spacing:8px;color:#0A2240">${otp}</span>
        </div>
        <p style="color:#888;font-size:12px">Expires in <strong>10 minutes</strong>. Do not share this code.</p>
        <p style="color:#888;font-size:12px">If you didn't request this, ignore this email.</p>
      </div>
    `,
  });
}
