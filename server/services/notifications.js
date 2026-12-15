const { v4: uuid } = require('uuid');
const { query } = require('../db');

async function createNotification(userId, type, title, body, data = null) {
  await query(
    'INSERT INTO notifications(id,user_id,type,title,body,data) VALUES($1,$2,$3,$4,$5,$6)',
    [uuid(), userId, type, title, body, data ? JSON.stringify(data) : null]
  );
}

async function emailAdapter({ to, subject, text, html }) {
  if (!process.env.EMAIL_PROVIDER) {
    return { configured: false, delivered: false };
  }

  if (process.env.EMAIL_PROVIDER === 'smtp') {
    if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
      return { configured: false, delivered: false };
    }

    const nodemailer = require('nodemailer');
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT || 587) === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });

    await transporter.sendMail({
      from: process.env.EMAIL_FROM || process.env.SMTP_USER,
      to,
      subject,
      text,
      ...(html ? { html } : {})
    });

    return { configured: true, delivered: true };
  }

  return {
    configured: true,
    delivered: false,
    reason: 'EMAIL_PROVIDER_TRANSPORT_NOT_CONFIGURED'
  };
}

module.exports = { createNotification, emailAdapter };
