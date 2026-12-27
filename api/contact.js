import { Resend } from 'resend';
import { enforceRateLimit } from '../lib/rate-limit.js';
import { getSessionUser } from '../lib/session-auth.js';
import { createPlanRequest, updatePlanRequest } from '../lib/plan-requests.js';
import { PLAN_CATALOG } from '../lib/plan-catalog.js';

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

const trim = (value, max = MAX_FIELD_CHARS) => String(value || '').trim().slice(0, max);
const clean = (value, max) => escapeHtml(trim(value, max));

// A signed-in plan request is stored. A storage failure must not
// stop the email, so it returns null instead of throwing.
async function savePlanRequest(req) {
  const plan = PLAN_CATALOG.find((item) => item.key === req.body?.plan)?.key;
  if (!plan) return null;
  try {
    const user = await getSessionUser(req);
    if (!user) return null;
    return await createPlanRequest({
      userId: user.id,
      name: user.name || trim(req.body?.name),
      email: user.email || '',
      contactEmail: trim(req.body?.email),
      phone: trim(req.body?.phone),
      plan,
      message: trim(req.body?.message, MAX_MESSAGE_CHARS),
    });
  } catch (err) {
    console.error('[contact] A plan request could not be saved:', err.message);
    return null;
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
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

  const saved = await savePlanRequest(req);
  // Once saved, the request has arrived even if the email alert does not.
  const emailFailed = (error) => (saved
    ? res.status(200).json({ success: true, saved: true, emailed: false })
    : res.status(500).json({ error }));

  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey) {
    console.error('[contact] An inquiry could not be sent: RESEND_API_KEY is not set.');
    return emailFailed('Email not configured');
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
      return emailFailed('Failed to send email');
    }
  } catch (err) {
    console.error('Email error:', err.message);
    return emailFailed('Failed to send email');
  }

  if (saved) {
    await updatePlanRequest(saved.id, { emailSent: true })
      .catch((err) => console.error('[contact] Could not mark a plan request as emailed:', err.message));
  }
  return res.status(200).json({ success: true, saved: !!saved, emailed: true });
}
