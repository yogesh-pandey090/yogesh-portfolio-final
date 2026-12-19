/**
 * Persistent Daily Development Tracker API (/api/devlog)
 *
 * Storage Hierarchy (Zero external npm dependencies):
 * 1. Upstash / Vercel KV REST API (KV_REST_API_URL + KV_REST_API_TOKEN) for serverless production
 * 2. Local JSON file store (data/dev-logs.json, or /tmp/dev-logs.json if read-only) for local Node/dev
 *
 * Security:
 * - Public GET returns ONLY published entries + computed analytics
 * - Admin GET (?all=1), POST, PUT, DELETE require Bearer token matching process.env.ADMIN_SECRET (or DEVLOG_ADMIN_TOKEN)
 * - Constant-time token comparison via crypto.timingSafeEqual
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const KV_KEY = 'yr_portfolio_devlogs_v1';

const LOCAL_DATA_DIR = path.join(process.cwd(), 'data');
const LOCAL_DATA_FILE = path.join(LOCAL_DATA_DIR, 'dev-logs.json');

function getKvConfig() {
  return {
    url: process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '',
    token: process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || ''
  };
}

function isVercelProduction() {
  return process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);
}

function getAdminSecret() {
  return process.env.ADMIN_SECRET || process.env.DEVLOG_ADMIN_TOKEN || '';
}

function isAuthorizedAdmin(req) {
  const secret = getAdminSecret();
  if (!secret) return { ok: false, reason: 'missing_admin_secret' };

  const authHeader = req.headers?.authorization || req.headers?.Authorization || '';
  if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    return { ok: false, reason: 'unauthorized' };
  }

  const token = authHeader.slice(7).trim();
  const a = Buffer.from(token);
  const b = Buffer.from(secret);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, reason: 'unauthorized' };
  }
  return { ok: true };
}

async function readStore() {
  const { url: kvUrl, token: kvToken } = getKvConfig();
  // Tier 1: Upstash / Vercel KV REST API
  if (kvUrl && kvToken) {
    try {
      const res = await fetch(`${kvUrl}/get/${encodeURIComponent(KV_KEY)}`, {
        headers: { Authorization: `Bearer ${kvToken}` },
        signal: AbortSignal.timeout(4000)
      });
      if (res.ok) {
        const json = await res.json();
        const raw = json?.result;
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : Array.isArray(raw) ? raw : [];
        return { logs: Array.isArray(parsed) ? parsed : [], storage: 'kv' };
      }
    } catch (e) {
      console.warn('[devlog] KV read error:', e.message);
    }
  }

  // Tier 2: Local JSON file store (local dev only)
  if (!isVercelProduction()) {
    try {
      if (fs.existsSync(LOCAL_DATA_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(LOCAL_DATA_FILE, 'utf8'));
        return { logs: Array.isArray(parsed) ? parsed : [], storage: 'file' };
      }
    } catch {}
    return { logs: [], storage: kvUrl && kvToken ? 'kv' : 'file' };
  }

  return { logs: [], storage: kvUrl && kvToken ? 'kv' : 'ephemeral-unconfigured' };
}

async function writeStore(logs) {
  const { url: kvUrl, token: kvToken } = getKvConfig();
  if (kvUrl && kvToken) {
    const res = await fetch(`${kvUrl}/set/${encodeURIComponent(KV_KEY)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${kvToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(JSON.stringify(logs)),
      signal: AbortSignal.timeout(4000)
    });
    if (!res.ok) {
      const err = new Error(`KV write failed with status ${res.status}`);
      err.statusCode = 503;
      err.storage = 'kv-error';
      throw err;
    }
    return 'kv';
  }

  if (isVercelProduction()) {
    const err = new Error('Persistent KV storage is not configured for production. Set KV_REST_API_URL and KV_REST_API_TOKEN.');
    err.statusCode = 503;
    err.storage = 'ephemeral-blocked';
    throw err;
  }

  fs.mkdirSync(LOCAL_DATA_DIR, { recursive: true });
  fs.writeFileSync(LOCAL_DATA_FILE, JSON.stringify(logs, null, 2), 'utf8');
  return 'file';
}

function sanitizeArray(val, maxItems = 20) {
  if (!Array.isArray(val)) return [];
  return val
    .map(item => String(item || '').trim().slice(0, 200))
    .filter(Boolean)
    .slice(0, maxItems);
}

function sanitizeEntry(body, existingId = null) {
  const nowIso = new Date().toISOString();
  const dateStr = typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date)
    ? body.date
    : nowIso.slice(0, 10);

  return {
    id: existingId || `log_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    date: dateStr,
    summary: String(body.summary || '').trim().slice(0, 600),
    projectsWorkedOn: sanitizeArray(body.projectsWorkedOn, 12),
    completedTasks: sanitizeArray(body.completedTasks, 20),
    pendingTasks: sanitizeArray(body.pendingTasks, 20),
    bugsFixed: sanitizeArray(body.bugsFixed, 15),
    featuresImplemented: sanitizeArray(body.featuresImplemented, 15),
    nextDayGoals: sanitizeArray(body.nextDayGoals, 15),
    milestones: sanitizeArray(body.milestones, 10),
    published: body.published !== false,
    updatedAt: nowIso
  };
}

function computeAnalytics(logs) {
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const weekAgo = new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10);
  const monthPrefix = todayStr.slice(0, 7);

  let completedCount = 0;
  let pendingCount = 0;
  const repoCounts = {};
  const activeDates = new Set();
  const milestones = [];

  for (const log of logs) {
    activeDates.add(log.date);
    completedCount += (log.completedTasks || []).length;
    pendingCount += (log.pendingTasks || []).length;
    for (const proj of (log.projectsWorkedOn || [])) {
      repoCounts[proj] = (repoCounts[proj] || 0) + 1;
    }
    for (const m of (log.milestones || [])) {
      milestones.push({ date: log.date, title: m });
    }
  }

  return {
    totalLogs: logs.length,
    activeDaysCount: activeDates.size,
    todayLogsCount: logs.filter(l => l.date === todayStr).length,
    weeklyLogsCount: logs.filter(l => l.date >= weekAgo).length,
    monthlyLogsCount: logs.filter(l => l.date.startsWith(monthPrefix)).length,
    completedTasksCount: completedCount,
    pendingTasksCount: pendingCount,
    projectBreakdown: Object.entries(repoCounts).map(([name, count]) => ({ name, count })),
    milestones: milestones.slice(0, 12),
    latestUpdatedAt: logs[0]?.updatedAt || null
  };
}

export default async function handler(req, res) {
  const method = (req.method || 'GET').toUpperCase();

  try {
    if (method === 'GET') {
      const { logs, storage } = await readStore();
      const sorted = [...logs].sort((a, b) => (b.date + b.updatedAt).localeCompare(a.date + a.updatedAt));
      const wantsAll = req.query?.all === '1' || req.query?.all === 'true';

      if (wantsAll) {
        const auth = isAuthorizedAdmin(req);
        if (!auth.ok) {
          return res.status(auth.reason === 'missing_admin_secret' ? 503 : 401).json({
            error: auth.reason === 'missing_admin_secret'
              ? 'ADMIN_SECRET is not configured on the server.'
              : 'Unauthorized admin request.'
          });
        }
        return res.status(200).json({
          entries: sorted,
          analytics: computeAnalytics(sorted),
          storage,
          admin: true
        });
      }

      const publishedOnly = sorted.filter(e => e.published !== false);
      return res.status(200).json({
        entries: publishedOnly,
        analytics: computeAnalytics(publishedOnly),
        storage,
        admin: false
      });
    }

    // All mutations require admin authorization
    const auth = isAuthorizedAdmin(req);
    if (!auth.ok) {
      return res.status(auth.reason === 'missing_admin_secret' ? 503 : 401).json({
        error: auth.reason === 'missing_admin_secret'
          ? 'ADMIN_SECRET is not configured on the server.'
          : 'Unauthorized: valid admin token required.'
      });
    }

    const body = req.body || {};
    const { logs } = await readStore();

    if (method === 'POST') {
      if (!body.summary && (!Array.isArray(body.completedTasks) || body.completedTasks.length === 0)) {
        return res.status(400).json({ error: 'Provide at least a summary or one completed task.' });
      }
      const entry = sanitizeEntry(body);
      const next = [entry, ...logs];
      const storage = await writeStore(next);
      return res.status(201).json({ entry, storage });
    }

    if (method === 'PUT') {
      const id = body.id || req.query?.id;
      if (!id) return res.status(400).json({ error: 'Entry id is required for update.' });
      const idx = logs.findIndex(e => e.id === id);
      if (idx === -1) return res.status(404).json({ error: 'Entry not found.' });

      const updated = sanitizeEntry(body, id);
      logs[idx] = updated;
      const storage = await writeStore(logs);
      return res.status(200).json({ entry: updated, storage });
    }

    if (method === 'DELETE') {
      const id = body.id || req.query?.id;
      if (!id) return res.status(400).json({ error: 'Entry id is required for deletion.' });
      const filtered = logs.filter(e => e.id !== id);
      if (filtered.length === logs.length) {
        return res.status(404).json({ error: 'Entry not found.' });
      }
      const storage = await writeStore(filtered);
      return res.status(200).json({ deletedId: id, storage });
    }

    return res.status(405).json({ error: 'Method not allowed.' });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      error: err.message || 'Internal server error.',
      ...(err.storage ? { storage: err.storage } : {})
    });
  }
}
