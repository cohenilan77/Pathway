import { Resend } from 'resend';
import { enforceRateLimit } from '../lib/rate-limit.js';

const MAX_FIELD_CHARS = 200;
const MAX_MESSAGE_CHARS = 5000;

function escapeHtml(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const clean = (value, max = MAX_FIELD_CHARS) => escapeHtml(String(value || '').trim().slice(0, max));

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  if (!(await enforceRateLimit(req, res, { name: 'contact', limit: 10, windowSeconds: 3600 }))) return;

  // Everything below goes into an HTML email, so it is escaped first.
  const name = clean(req.body?.name);
  const email = clean(req.body?.email);
  const phone = clean(req.body?.phone);
  const program = clean(req.body?.program);
  const message = clean(req.body?.message, MAX_MESSAGE_CHARS);
  if (!name || !email.includes('@')) return res.status(400).json({ error: 'Name and a valid email are required.' });

  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey) {
    console.error('[contact] An inquiry could not be sent: RESEND_API_KEY is not set.');
    return res.status(500).json({ error: 'Email not configured' });
  }

  try {
    const resend = new Resend(apiKey);
    const { error } = await resend.emails.send({
      from: 'Pathway Admissions <onboarding@resend.dev>',
      to: 'cohenilan@gmail.com',
      subject: 'Pathway Elite Strategy — Upgrade Inquiry',
      html: `
        <h2 style="color:#16233f;font-family:Georgia,serif">New Upgrade Inquiry</h2>
        <table style="font-family:Arial,sans-serif;font-size:14px;border-collapse:collapse">
          <tr><td style="padding:6px 16px 6px 0;color:#666;font-weight:600">Name</td><td>${name}</td></tr>
          <tr><td style="padding:6px 16px 6px 0;color:#666;font-weight:600">Email</td><td>${email}</td></tr>
          <tr><td style="padding:6px 16px 6px 0;color:#666;font-weight:600">Phone</td><td>${phone || '—'}</td></tr>
          <tr><td style="padding:6px 16px 6px 0;color:#666;font-weight:600">Program</td><td>${program || '—'}</td></tr>
        </table>
        <p style="font-family:Arial,sans-serif;font-size:14px;margin-top:16px"><strong>Message:</strong><br>${message.replace(/\n/g, '<br>')}</p>
        <hr style="margin-top:24px;border-color:#eee"/>
        <p style="font-family:Arial,sans-serif;font-size:11px;color:#999">Sent via Pathway Private Office</p>
      `,
    });

    if (error) {
      console.error('Resend error:', error);
      return res.status(500).json({ error: 'Failed to send email' });
    }

    return res.status(200).json({ success: true });
  } catch (err) {
    console.error('Email error:', err.message);
    return res.status(500).json({ error: 'Failed to send email' });
  }
}
