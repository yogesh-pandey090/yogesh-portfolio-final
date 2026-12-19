/**
 * Persistent Background Synchronization Endpoint (/api/sync)
 *
 * Designed for:
 * - Vercel Cron scheduled daily sync (vercel.json -> "0 6 * * *")
 * - Manual refresh with rate limiting
 * - Persistent storage in Upstash/Vercel KV REST API or local data/snapshots.json
 * - Preserves previously verified platform snapshots when a source is temporarily unavailable
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const SNAPSHOTS_KEY = 'yr_portfolio_snapshots_v1';
const LOCAL_DIR = path.join(process.cwd(), 'data');
const LOCAL_FILE = path.join(LOCAL_DIR, 'snapshots.json');

function getKvConfig() {
  return {
    url: process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '',
    token: process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || ''
  };
}

function isVercelProduction() {
  return process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);
}

function safeTokenMatch(token, secret) {
  if (!token || !secret) return false;
  const a = Buffer.from(token);
  const b = Buffer.from(secret);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function isAuthorizedSync(req) {
  const cronSecret = process.env.CRON_SECRET || '';
  const adminSecret = process.env.ADMIN_SECRET || '';
  if (!cronSecret && !adminSecret) {
    return {
      ok: false,
      status: 503,
      error: 'Sync authentication is not configured (set CRON_SECRET or ADMIN_SECRET).'
    };
  }

  const authHeader = req.headers?.authorization || req.headers?.Authorization || '';
  if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      status: 401,
      error: 'Unauthorized: valid CRON_SECRET or ADMIN_SECRET Bearer token required.'
    };
  }

  const token = authHeader.slice(7).trim();
  if (safeTokenMatch(token, cronSecret) || safeTokenMatch(token, adminSecret)) {
    return { ok: true };
  }

  return {
    ok: false,
    status: 401,
    error: 'Unauthorized: invalid sync token.'
  };
}

export async function readSnapshotsStore() {
  const { url: kvUrl, token: kvToken } = getKvConfig();
  if (kvUrl && kvToken) {
    try {
      const res = await fetch(`${kvUrl}/get/${encodeURIComponent(SNAPSHOTS_KEY)}`, {
        headers: { Authorization: `Bearer ${kvToken}` },
        signal: AbortSignal.timeout(4000)
      });
      if (res.ok) {
        const json = await res.json();
        const raw = json?.result;
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : Array.isArray(raw) ? raw : [];
        return { snapshots: Array.isArray(parsed) ? parsed : [], storage: 'kv' };
      }
    } catch {}
  }

  if (!isVercelProduction()) {
    try {
      if (fs.existsSync(LOCAL_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(LOCAL_FILE, 'utf8'));
        return { snapshots: Array.isArray(parsed) ? parsed : [], storage: 'file' };
      }
    } catch {}
    return { snapshots: [], storage: kvUrl && kvToken ? 'kv' : 'file' };
  }

  return { snapshots: [], storage: kvUrl && kvToken ? 'kv' : 'ephemeral-unconfigured' };
}

async function writeSnapshotsStore(snapshots) {
  const trimmed = snapshots.slice(-365);
  const { url: kvUrl, token: kvToken } = getKvConfig();

  if (kvUrl && kvToken) {
    const res = await fetch(`${kvUrl}/set/${encodeURIComponent(SNAPSHOTS_KEY)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${kvToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(JSON.stringify(trimmed)),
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

  fs.mkdirSync(LOCAL_DIR, { recursive: true });
  fs.writeFileSync(LOCAL_FILE, JSON.stringify(trimmed, null, 2), 'utf8');
  return 'file';
}

async function fetchLeetCodeSnapshot() {
  const query = JSON.stringify({
    query: `query getUserProfile($username: String!) {
      matchedUser(username: $username) {
        submitStatsGlobal {
          acSubmissionNum { difficulty count submissions }
          totalSubmissionNum { difficulty count submissions }
        }
        profile { ranking }
      }
    }`,
    variables: { username: 'Yogesh_090' }
  });

  const res = await fetch('https://leetcode.com/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0' },
    body: query,
    signal: AbortSignal.timeout(5000)
  });
  if (!res.ok) throw new Error(`LeetCode HTTP ${res.status}`);
  const data = await res.json();
  const ac = data?.data?.matchedUser?.submitStatsGlobal?.acSubmissionNum;
  if (!Array.isArray(ac)) throw new Error('Invalid LeetCode payload');

  const allAc = ac.find(n => n.difficulty === 'All');
  const tot = data?.data?.matchedUser?.submitStatsGlobal?.totalSubmissionNum?.find(n => n.difficulty === 'All');
  return {
    status: 'LIVE',
    source: 'leetcode-graphql',
    syncedAt: new Date().toISOString(),
    totalSolved: allAc?.count ?? null,
    easySolved: ac.find(n => n.difficulty === 'Easy')?.count ?? null,
    mediumSolved: ac.find(n => n.difficulty === 'Medium')?.count ?? null,
    hardSolved: ac.find(n => n.difficulty === 'Hard')?.count ?? null,
    totalSubmissions: tot?.submissions ?? null,
    acceptanceRate: tot?.submissions > 0 && allAc ? Number(((allAc.submissions / tot.submissions) * 100).toFixed(1)) : null,
    ranking: data?.data?.matchedUser?.profile?.ranking ?? null
  };
}

async function fetchGitHubSnapshot() {
  const headers = { 'Accept': 'application/vnd.github+json', 'User-Agent': 'yogesh-portfolio-sync' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch('https://api.github.com/users/yogesh-pandey090', {
    headers,
    signal: AbortSignal.timeout(5000)
  });
  if (!res.ok) throw new Error(`GitHub HTTP ${res.status}`);
  const u = await res.json();
  return {
    status: 'LIVE',
    source: 'github-rest',
    syncedAt: new Date().toISOString(),
    publicRepos: u.public_repos,
    followers: u.followers
  };
}

async function fetchCodeforcesSnapshot() {
  const res = await fetch('https://codeforces.com/api/user.info?handles=Yogesh_Pandey', {
    signal: AbortSignal.timeout(5000)
  });
  if (!res.ok) throw new Error(`Codeforces HTTP ${res.status}`);
  const json = await res.json();
  if (json?.status !== 'OK' || !json.result?.[0]) throw new Error(json?.comment || 'Codeforces error');
  const u = json.result[0];
  return {
    status: 'LIVE',
    source: 'codeforces-api',
    syncedAt: new Date().toISOString(),
    rating: typeof u.rating === 'number' ? u.rating : null,
    maxRating: typeof u.maxRating === 'number' ? u.maxRating : null,
    rank: u.rank || 'Unrated'
  };
}

export default async function handler(req, res) {
  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const auth = isAuthorizedSync(req);
  if (!auth.ok) {
    return res.status(auth.status).json({ error: auth.error });
  }

  const { snapshots } = await readSnapshotsStore();
  const latest = snapshots[snapshots.length - 1] || null;

  const [lcRes, ghRes, cfRes] = await Promise.allSettled([
    fetchLeetCodeSnapshot(),
    fetchGitHubSnapshot(),
    fetchCodeforcesSnapshot()
  ]);

  const preserveOrFail = (settled, prev, fallbackSource) => {
    if (settled.status === 'fulfilled') return settled.value;
    if (prev) return { ...prev, status: 'PRESERVED', lastError: settled.reason?.message || 'Fetch failed' };
    return { status: 'UNAVAILABLE', source: fallbackSource, syncedAt: null, lastError: settled.reason?.message || 'Fetch failed' };
  };

  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const newSnapshot = {
    date: today,
    timestamp: nowIso,
    platforms: {
      leetcode: preserveOrFail(lcRes, latest?.platforms?.leetcode, 'leetcode-graphql'),
      github: preserveOrFail(ghRes, latest?.platforms?.github, 'github-rest'),
      codeforces: preserveOrFail(cfRes, latest?.platforms?.codeforces, 'codeforces-api')
    }
  };

  // Replace today's snapshot if one already exists for today, otherwise append
  const nextSnapshots = snapshots.filter(s => s.date !== today);
  nextSnapshots.push(newSnapshot);

  try {
    const storage = await writeSnapshotsStore(nextSnapshots);
    return res.status(200).json({
      synced: true,
      storage,
      totalSnapshots: nextSnapshots.length,
      snapshot: newSnapshot
    });
  } catch (err) {
    return res.status(err.statusCode || 503).json({
      synced: false,
      error: err.message || 'Unable to persist snapshot.',
      storage: err.storage || 'ephemeral-blocked'
    });
  }
}
