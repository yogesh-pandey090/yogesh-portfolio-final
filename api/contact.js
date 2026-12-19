/**
 * Production Contact Form & Email Delivery Endpoint (/api/contact)
 *
 * - Delivers inquiries to yp673179@gmail.com via Resend REST API
 * - Server-side secret isolation (RESEND_API_KEY, RESEND_FROM_EMAIL)
 * - Input validation, header-injection sanitization, honeypot spam trap,
 *   per-IP rate limiting (5 req / 10 min), and 5-minute duplicate-submission protection
 * - Never falsely reports delivery on failure; stores fallback queue in KV (or local file) if configured
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const RECIPIENT_EMAIL = 'yp673179@gmail.com';
const KV_QUEUE_KEY = 'yr_portfolio_contact_queue_v1';
const LOCAL_QUEUE_FILE = path.join(process.cwd(), 'data', 'contact-submissions.json');

const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQUESTS = 5;
const DEDUP_WINDOW_MS = 5 * 60 * 1000;

export const contactRateBuckets = new Map();
export const recentSubmissionHashes = new Map();

function checkRateLimit(ip) {
  const now = Date.now();
  if (contactRateBuckets.size > 1000) {
    for (const [k, list] of contactRateBuckets.entries()) {
      const active = list.filter(ts => now - ts < RATE_WINDOW_MS);
      if (active.length === 0) contactRateBuckets.delete(k);
      else contactRateBuckets.set(k, active);
    }
  }
  const history = (contactRateBuckets.get(ip) || []).filter(ts => now - ts < RATE_WINDOW_MS);
  if (history.length >= RATE_MAX_REQUESTS) {
    const retryAfterSec = Math.max(1, Math.ceil((RATE_WINDOW_MS - (now - history[0])) / 1000));
    return { allowed: false, retryAfterSec };
  }
  history.push(now);
  contactRateBuckets.set(ip, history);
  return { allowed: true, retryAfterSec: 0 };
}

function isDuplicateSubmission(email, subject, message) {
  const now = Date.now();
  for (const [hash, ts] of recentSubmissionHashes.entries()) {
    if (now - ts >= DEDUP_WINDOW_MS) recentSubmissionHashes.delete(hash);
  }
  const digest = crypto
    .createHash('sha256')
    .update(`${email.toLowerCase()}|${subject}|${message}`)
    .digest('hex');
  const prev = recentSubmissionHashes.get(digest);
  if (prev && now - prev < DEDUP_WINDOW_MS) {
    return true;
  }
  recentSubmissionHashes.set(digest, now);
  return false;
}

function cleanSingleLine(val, maxLen) {
  return String(val || '').replace(/[\r\n]+/g, ' ').trim().slice(0, maxLen);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 160;
}

function isVercelProduction() {
  return process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);
}

async function storeFallbackSubmission(entry) {
  const kvUrl = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
  const kvToken = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';

  if (kvUrl && kvToken) {
    try {
      const getRes = await fetch(`${kvUrl}/get/${encodeURIComponent(KV_QUEUE_KEY)}`, {
        headers: { Authorization: `Bearer ${kvToken}` },
        signal: AbortSignal.timeout(4000)
      });
      let existing = [];
      if (getRes.ok) {
        const json = await getRes.json();
        const raw = json?.result;
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : Array.isArray(raw) ? raw : [];
        if (Array.isArray(parsed)) existing = parsed;
      }
      const next = [entry, ...existing].slice(0, 100);
      const setRes = await fetch(`${kvUrl}/set/${encodeURIComponent(KV_QUEUE_KEY)}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${kvToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(JSON.stringify(next)),
        signal: AbortSignal.timeout(4000)
      });
      if (setRes.ok) return 'kv';
    } catch {
      return null;
    }
  }

  if (!isVercelProduction()) {
    try {
      fs.mkdirSync(path.dirname(LOCAL_QUEUE_FILE), { recursive: true });
      let existing = [];
      if (fs.existsSync(LOCAL_QUEUE_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(LOCAL_QUEUE_FILE, 'utf8'));
        if (Array.isArray(parsed)) existing = parsed;
      }
      const next = [entry, ...existing].slice(0, 100);
      fs.writeFileSync(LOCAL_QUEUE_FILE, JSON.stringify(next, null, 2), 'utf8');
      return 'file';
    } catch {
      return null;
    }
  }

  return null;
}

export default async function handler(req, res) {
  if ((req.method || 'GET').toUpperCase() !== 'POST') {
    return res.status(405).json({ ok: false, delivered: false, error: 'Method not allowed' });
  }

  const clientIp = String(req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || 'local').split(',')[0].trim();
  const rate = checkRateLimit(clientIp);
  if (!rate.allowed) {
    return res.status(429).json({
      ok: false,
      delivered: false,
      code: 'rate_limited',
      error: `Too many messages sent. Please try again in ${rate.retryAfterSec}s.`
    });
  }

  const body = req.body || {};

  // Honeypot spam trap
  if (typeof body.website === 'string' && body.website.trim().length > 0) {
    return res.status(400).json({ ok: false, delivered: false, code: 'spam_detected', error: 'Submission rejected.' });
  }

  const name = cleanSingleLine(body.name, 100);
  const email = cleanSingleLine(body.email, 160);
  const subject = cleanSingleLine(body.subject, 180);
  const message = String(body.message || '').trim().slice(0, 3000);

  if (!name || !email || !subject || !message) {
    return res.status(400).json({ ok: false, delivered: false, error: 'All fields (name, email, subject, message) are required.' });
  }
  if (!isValidEmail(email)) {
    return res.status(400).json({ ok: false, delivered: false, error: 'Please provide a valid email address.' });
  }
  if (message.length < 5) {
    return res.status(400).json({ ok: false, delivered: false, error: 'Message must be at least 5 characters.' });
  }

  if (isDuplicateSubmission(email, subject, message)) {
    return res.status(409).json({
      ok: false,
      delivered: false,
      code: 'duplicate_submission',
      error: 'This exact message was already submitted recently. Please wait a few minutes before resending.'
    });
  }

  const resendKey = process.env.RESEND_API_KEY || '';
  const fromEmail = process.env.RESEND_FROM_EMAIL || '';

  const fallbackRecord = {
    id: crypto.randomUUID(),
    receivedAt: new Date().toISOString(),
    name,
    email,
    subject,
    message
  };

  if (!resendKey || !fromEmail) {
    const storedIn = await storeFallbackSubmission({ ...fallbackRecord, reason: 'email_not_configured' });
    return res.status(503).json({
      ok: false,
      delivered: false,
      storedIn,
      code: 'email_not_configured',
      error: 'Email delivery provider is not configured on the server (set RESEND_API_KEY and RESEND_FROM_EMAIL).'
    });
  }

  try {
    const emailRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [RECIPIENT_EMAIL],
        reply_to: email,
        subject: `[Portfolio Inquiry] ${subject} — ${name}`,
        text: `New portfolio message\n\nName: ${name}\nEmail: ${email}\nSubject: ${subject}\n\nMessage:\n${message}\n\nSent at: ${fallbackRecord.receivedAt}`,
        html: `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background: #0b0d16; color: #f1f5f9; border: 1px solid #312e81; border-radius: 10px;">
            <h2 style="margin: 0 0 12px; color: #c084fc;">New Portfolio Inquiry</h2>
            <p style="margin: 4px 0;"><strong>Name:</strong> ${escapeHtml(name)}</p>
            <p style="margin: 4px 0;"><strong>Email:</strong> ${escapeHtml(email)}</p>
            <p style="margin: 4px 0 16px;"><strong>Subject:</strong> ${escapeHtml(subject)}</p>
            <div style="padding: 14px; background: #131628; border-radius: 8px; white-space: pre-wrap; line-height: 1.55;">${escapeHtml(message)}</div>
            <p style="margin-top: 16px; font-size: 12px; color: #94a3b8;">Received at ${fallbackRecord.receivedAt} · Reply directly to respond to ${escapeHtml(email)}</p>
          </div>
        `
      }),
      signal: AbortSignal.timeout(8000)
    });

    const data = await emailRes.json().catch(() => ({}));
    if (!emailRes.ok || !data?.id) {
      const storedIn = await storeFallbackSubmission({ ...fallbackRecord, reason: `provider_http_${emailRes.status}` });
      return res.status(502).json({
        ok: false,
        delivered: false,
        storedIn,
        code: 'provider_error',
        error: data?.message || `Email provider rejected request (HTTP ${emailRes.status}).`
      });
    }

    return res.status(200).json({
      ok: true,
      delivered: true,
      provider: 'resend',
      messageId: data.id
    });
  } catch (err) {
    const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
    const storedIn = await storeFallbackSubmission({ ...fallbackRecord, reason: isTimeout ? 'timeout' : 'network_error' });
    return res.status(isTimeout ? 504 : 502).json({
      ok: false,
      delivered: false,
      storedIn,
      code: isTimeout ? 'timeout' : 'network_error',
      error: isTimeout ? 'Email delivery request timed out.' : `Email delivery failed: ${err.message}`
    });
  }
}
