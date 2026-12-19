import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import chatHandler, { rateBuckets, pruneRateBuckets } from '../api/chat.js';
import healthHandler from '../api/health.js';
import devlogHandler from '../api/devlog.js';
import syncHandler from '../api/sync.js';
import snapshotsHandler from '../api/snapshots.js';
import githubActivityHandler from '../api/github-activity.js';
import javaRunHandler from '../api/java-run.js';
import contactHandler, { contactRateBuckets, recentSubmissionHashes } from '../api/contact.js';

function invokeHandler(handler, reqOverrides = {}) {
  return new Promise(async (resolve) => {
    let statusCode = 200;
    const req = {
      method: 'GET',
      headers: {},
      query: {},
      body: {},
      ...reqOverrides
    };
    const res = {
      status(code) { statusCode = code; return this; },
      json(body) { resolve({ status: statusCode, body }); },
      send(text) { resolve({ status: statusCode, body: text }); }
    };
    await handler(req, res);
  });
}

// Preserve local data files if they exist before tests
const dataDir = path.join(process.cwd(), 'data');
const devlogsFile = path.join(dataDir, 'dev-logs.json');
const snapshotsFile = path.join(dataDir, 'snapshots.json');
const contactQueueFile = path.join(dataDir, 'contact-submissions.json');
const hadDataDir = fs.existsSync(dataDir);
const prevDevlogs = fs.existsSync(devlogsFile) ? fs.readFileSync(devlogsFile, 'utf8') : null;
const prevSnapshots = fs.existsSync(snapshotsFile) ? fs.readFileSync(snapshotsFile, 'utf8') : null;
const prevContactQueue = fs.existsSync(contactQueueFile) ? fs.readFileSync(contactQueueFile, 'utf8') : null;

test.after(() => {
  if (prevDevlogs !== null) fs.writeFileSync(devlogsFile, prevDevlogs, 'utf8');
  else if (fs.existsSync(devlogsFile)) fs.unlinkSync(devlogsFile);

  if (prevSnapshots !== null) fs.writeFileSync(snapshotsFile, prevSnapshots, 'utf8');
  else if (fs.existsSync(snapshotsFile)) fs.unlinkSync(snapshotsFile);

  if (prevContactQueue !== null) fs.writeFileSync(contactQueueFile, prevContactQueue, 'utf8');
  else if (fs.existsSync(contactQueueFile)) fs.unlinkSync(contactQueueFile);

  if (!hadDataDir && fs.existsSync(dataDir)) {
    try { fs.rmdirSync(dataDir); } catch {}
  }
});

test('GET /api/health returns readiness booleans without exposing secrets', async () => {
  const { status, body } = await invokeHandler(healthHandler);
  assert.equal(status, 200);
  assert.equal(body.ok, true);
  assert.equal(typeof body.capabilities.aiConfigured, 'boolean');
  assert.equal(JSON.stringify(body).includes('AIza'), false);
});

test('POST /api/chat validates method, empty/long input, and missing credentials', async () => {
  const getRes = await invokeHandler(chatHandler, { method: 'GET' });
  assert.equal(getRes.status, 405);

  const emptyRes = await invokeHandler(chatHandler, { method: 'POST', headers: { 'x-forwarded-for': '198.51.100.1' }, body: { message: '   ' } });
  assert.equal(emptyRes.status, 400);

  const longRes = await invokeHandler(chatHandler, { method: 'POST', headers: { 'x-forwarded-for': '198.51.100.2' }, body: { message: 'x'.repeat(501) } });
  assert.equal(longRes.status, 400);

  const prevKeys = [process.env.GEMINI_API_KEY, process.env.OPENAI_API_KEY, process.env.ANTHROPIC_API_KEY];
  delete process.env.GEMINI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;

  const noKeyRes = await invokeHandler(chatHandler, { method: 'POST', headers: { 'x-forwarded-for': '198.51.100.3' }, body: { message: 'What is Java?' } });
  assert.equal(noKeyRes.status, 200);
  assert.equal(noKeyRes.body.fallback, true);
  assert.equal(noKeyRes.body.reason, 'missing_credentials');

  if (prevKeys[0]) process.env.GEMINI_API_KEY = prevKeys[0];
  if (prevKeys[1]) process.env.OPENAI_API_KEY = prevKeys[1];
  if (prevKeys[2]) process.env.ANTHROPIC_API_KEY = prevKeys[2];
});

test('POST /api/chat handles Gemini mock, fallback to OpenAI, provider failure, and 429 rate limit', async () => {
  const origFetch = globalThis.fetch;
  const prevG = process.env.GEMINI_API_KEY;
  const prevO = process.env.OPENAI_API_KEY;
  process.env.GEMINI_API_KEY = 'mock-g-key';
  process.env.OPENAI_API_KEY = 'mock-o-key';

  // 1. Gemini 200
  globalThis.fetch = async () => new Response(JSON.stringify({
    candidates: [{ content: { parts: [{ text: JSON.stringify({ reply: 'Mock Gemini answer.', action: null }) }] } }]
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });

  const okRes = await invokeHandler(chatHandler, {
    method: 'POST',
    headers: { 'x-forwarded-for': '198.51.100.10' },
    body: { message: 'Explain OOP', history: [{ role: 'user', text: 'Hi' }] }
  });
  assert.equal(okRes.status, 200);
  assert.equal(okRes.body.provider, 'gemini');
  assert.equal(okRes.body.reply, 'Mock Gemini answer.');

  // 2. Gemini 500 -> OpenAI fallback
  globalThis.fetch = async (url) => {
    if (String(url).includes('generativelanguage')) return new Response('err', { status: 500 });
    return new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify({ reply: 'OpenAI fallback.', action: null }) } }]
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  const fbRes = await invokeHandler(chatHandler, {
    method: 'POST',
    headers: { 'x-forwarded-for': '198.51.100.11' },
    body: { message: 'Fallback test' }
  });
  assert.equal(fbRes.status, 200);
  assert.equal(fbRes.body.provider, 'openai');

  // 3. All providers fail -> provider_error
  globalThis.fetch = async () => new Response('err', { status: 500 });
  const failRes = await invokeHandler(chatHandler, {
    method: 'POST',
    headers: { 'x-forwarded-for': '198.51.100.12' },
    body: { message: 'Fail test' }
  });
  assert.equal(failRes.status, 200);
  assert.equal(failRes.body.fallback, true);
  assert.equal(failRes.body.reason, 'provider_error');

  // 4. Rate limit after 25 requests from same IP
  let got429 = false;
  for (let i = 0; i < 27; i++) {
    const r = await invokeHandler(chatHandler, {
      method: 'POST',
      headers: { 'x-forwarded-for': '198.51.100.99' },
      body: { message: 'Rate test' }
    });
    if (r.status === 429) { got429 = true; break; }
  }
  assert.equal(got429, true);

  globalThis.fetch = origFetch;
  if (prevG) process.env.GEMINI_API_KEY = prevG; else delete process.env.GEMINI_API_KEY;
  if (prevO) process.env.OPENAI_API_KEY = prevO; else delete process.env.OPENAI_API_KEY;
});

test('/api/devlog enforces admin auth and supports CRUD persistence', async () => {
  const prevAdmin = process.env.ADMIN_SECRET;
  process.env.ADMIN_SECRET = 'test-admin-secret';

  const unauth = await invokeHandler(devlogHandler, { method: 'POST', body: { summary: 'No auth' } });
  assert.equal(unauth.status, 401);

  const created = await invokeHandler(devlogHandler, {
    method: 'POST',
    headers: { authorization: 'Bearer test-admin-secret' },
    body: { date: '2026-12-19', summary: 'Automated test log', completedTasks: ['Run test'], published: true }
  });
  assert.equal(created.status, 201);
  const id = created.body.entry.id;

  const list = await invokeHandler(devlogHandler, { method: 'GET' });
  assert.equal(list.status, 200);
  assert.ok(list.body.entries.some(e => e.id === id));

  const updated = await invokeHandler(devlogHandler, {
    method: 'PUT',
    headers: { authorization: 'Bearer test-admin-secret' },
    body: { id, summary: 'Updated test log', published: true }
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.entry.summary, 'Updated test log');

  const deleted = await invokeHandler(devlogHandler, {
    method: 'DELETE',
    headers: { authorization: 'Bearer test-admin-secret' },
    query: { id }
  });
  assert.equal(deleted.status, 200);

  if (prevAdmin) process.env.ADMIN_SECRET = prevAdmin; else delete process.env.ADMIN_SECRET;
});

test('/api/sync and /api/snapshots record snapshots and handle partial source failures', async () => {
  const origFetch = globalThis.fetch;
  const prevAdmin = process.env.ADMIN_SECRET;
  process.env.ADMIN_SECRET = 'test-sync-secret';

  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('leetcode.com')) {
      return new Response(JSON.stringify({
        data: { matchedUser: { submitStatsGlobal: { acSubmissionNum: [{ difficulty: 'All', count: 131, submissions: 200 }], totalSubmissionNum: [{ difficulty: 'All', count: 131, submissions: 250 }] }, profile: { ranking: 100 } } }
      }), { status: 200 });
    }
    if (u.includes('api.github.com')) {
      return new Response(JSON.stringify({ public_repos: 18, followers: 1 }), { status: 200 });
    }
    return new Response('down', { status: 503 });
  };

  const syncUnauth = await invokeHandler(syncHandler, { method: 'POST' });
  assert.equal(syncUnauth.status, 401);

  const syncBadMethod = await invokeHandler(syncHandler, { method: 'DELETE', headers: { authorization: 'Bearer test-sync-secret' } });
  assert.equal(syncBadMethod.status, 405);

  const syncRes = await invokeHandler(syncHandler, {
    method: 'POST',
    headers: { authorization: 'Bearer test-sync-secret' }
  });
  assert.equal(syncRes.status, 200);
  assert.equal(syncRes.body.synced, true);
  assert.equal(syncRes.body.storage, 'file');
  assert.equal(syncRes.body.snapshot.platforms.leetcode.totalSolved, 131);
  assert.equal(syncRes.body.snapshot.platforms.codeforces.status, 'UNAVAILABLE');

  // Vercel Cron uses GET with Bearer CRON_SECRET
  const prevCron = process.env.CRON_SECRET;
  process.env.CRON_SECRET = 'test-cron-secret';
  const cronRes = await invokeHandler(syncHandler, {
    method: 'GET',
    headers: { authorization: 'Bearer test-cron-secret' }
  });
  assert.equal(cronRes.status, 200);
  assert.equal(cronRes.body.synced, true);
  if (prevCron) process.env.CRON_SECRET = prevCron; else delete process.env.CRON_SECRET;

  // Missing secrets -> 503
  delete process.env.ADMIN_SECRET;
  delete process.env.CRON_SECRET;
  const noSecretSync = await invokeHandler(syncHandler, { method: 'POST' });
  assert.equal(noSecretSync.status, 503);

  const snapRes = await invokeHandler(snapshotsHandler, { method: 'GET' });
  assert.equal(snapRes.status, 200);
  assert.ok(snapRes.body.totalSnapshots >= 1);

  globalThis.fetch = origFetch;
  if (prevAdmin) process.env.ADMIN_SECRET = prevAdmin; else delete process.env.ADMIN_SECRET;
});

test('/api/github-activity aggregates commits and handles 403 rate limit', async () => {
  const origFetch = globalThis.fetch;

  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('/events/public')) {
      return new Response(JSON.stringify([
        { type: 'PushEvent', created_at: '2026-12-19T01:00:00Z', repo: { name: 'yogesh-pandey090/yogesh-portfolio' }, payload: { size: 3 } }
      ]), { status: 200 });
    }
    if (u.includes('/users/')) return new Response(JSON.stringify({ login: 'yogesh-pandey090', public_repos: 18, followers: 1 }), { status: 200 });
    return new Response(JSON.stringify({ total_count: 2, items: [] }), { status: 200 });
  };

  const ok = await invokeHandler(githubActivityHandler, { query: { username: 'yogesh-pandey090' } });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.summary.recentCommitsTotal, 3);

  globalThis.fetch = async () => new Response('rate limited', { status: 403 });
  const limited = await invokeHandler(githubActivityHandler, { query: { username: 'yogesh-pandey090' } });
  assert.equal(limited.status, 403);
  assert.equal(limited.body.rateLimited, true);

  globalThis.fetch = origFetch;
});

test('Production-mode (VERCEL=1) blocks ephemeral /tmp writes with 503 when KV is unconfigured', async () => {
  const prevVercel = process.env.VERCEL;
  const prevAdmin = process.env.ADMIN_SECRET;
  const prevKvUrl = process.env.KV_REST_API_URL;
  const prevKvToken = process.env.KV_REST_API_TOKEN;
  const prevUpUrl = process.env.UPSTASH_REDIS_REST_URL;
  const prevUpToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  process.env.VERCEL = '1';
  process.env.ADMIN_SECRET = 'test-prod-secret';
  delete process.env.KV_REST_API_URL;
  delete process.env.KV_REST_API_TOKEN;
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;

  const devlogWrite = await invokeHandler(devlogHandler, {
    method: 'POST',
    headers: { authorization: 'Bearer test-prod-secret' },
    body: { summary: 'Should block in prod without KV', published: true }
  });
  assert.equal(devlogWrite.status, 503);
  assert.equal(devlogWrite.body.storage, 'ephemeral-blocked');

  const syncWrite = await invokeHandler(syncHandler, {
    method: 'POST',
    headers: { authorization: 'Bearer test-prod-secret' }
  });
  assert.equal(syncWrite.status, 503);
  assert.equal(syncWrite.body.storage, 'ephemeral-blocked');

  if (prevVercel !== undefined) process.env.VERCEL = prevVercel; else delete process.env.VERCEL;
  if (prevAdmin !== undefined) process.env.ADMIN_SECRET = prevAdmin; else delete process.env.ADMIN_SECRET;
  if (prevKvUrl !== undefined) process.env.KV_REST_API_URL = prevKvUrl;
  if (prevKvToken !== undefined) process.env.KV_REST_API_TOKEN = prevKvToken;
  if (prevUpUrl !== undefined) process.env.UPSTASH_REDIS_REST_URL = prevUpUrl;
  if (prevUpToken !== undefined) process.env.UPSTASH_REDIS_REST_TOKEN = prevUpToken;
});

test('/api/chat pruneRateBuckets removes stale IP entries while preserving active ones', () => {
  const now = Date.now();
  rateBuckets.set('stale-ip', [now - 120_000]);
  rateBuckets.set('active-ip', [now - 5_000]);
  pruneRateBuckets(now);
  assert.equal(rateBuckets.has('stale-ip'), false);
  assert.equal(rateBuckets.has('active-ip'), true);
  rateBuckets.delete('active-ip');
});

test('POST /api/java-run compiles & executes real Java, STDIN, compile/runtime errors, security, and timeout', async () => {
  // 1. Hello World + arithmetic
  const helloRes = await invokeHandler(javaRunHandler, {
    method: 'POST',
    headers: { 'x-forwarded-for': '198.51.100.201' },
    body: {
      code: `public class Main {\n  public static void main(String[] args) {\n    System.out.println("Hello Yogesh!");\n    int a = 10, b = 20;\n    System.out.println("Sum = " + (a + b));\n  }\n}`
    }
  });
  assert.equal(helloRes.status, 200);
  assert.equal(helloRes.body.ok, true);
  assert.match(helloRes.body.stdout, /Hello Yogesh!/);
  assert.match(helloRes.body.stdout, /Sum = 30/);

  // 2. STDIN + OOP
  const stdinRes = await invokeHandler(javaRunHandler, {
    method: 'POST',
    headers: { 'x-forwarded-for': '198.51.100.202' },
    body: {
      code: `import java.util.Scanner;\nclass Greeter { String greet(String n) { return "Hi " + n; } }\npublic class Main {\n  public static void main(String[] args) {\n    Scanner sc = new Scanner(System.in);\n    System.out.println(new Greeter().greet(sc.next()));\n  }\n}`,
      stdin: 'Yogesh'
    }
  });
  assert.equal(stdinRes.status, 200);
  assert.equal(stdinRes.body.ok, true);
  assert.match(stdinRes.body.stdout, /Hi Yogesh/);

  // 3. Compilation error
  const compErr = await invokeHandler(javaRunHandler, {
    method: 'POST',
    headers: { 'x-forwarded-for': '198.51.100.203' },
    body: { code: 'public class Main { public static void main(String[] a) { int x = ; } }' }
  });
  assert.equal(compErr.status, 200);
  assert.equal(compErr.body.ok, false);
  assert.equal(compErr.body.phase, 'compile');

  // 4. Runtime exception
  const runErr = await invokeHandler(javaRunHandler, {
    method: 'POST',
    headers: { 'x-forwarded-for': '198.51.100.204' },
    body: { code: 'public class Main { public static void main(String[] a) { System.out.println(1 / 0); } }' }
  });
  assert.equal(runErr.status, 200);
  assert.equal(runErr.body.ok, false);
  assert.equal(runErr.body.phase, 'runtime');
  assert.match(runErr.body.stderr, /ArithmeticException/);

  // 5. Security sandbox block
  const secErr = await invokeHandler(javaRunHandler, {
    method: 'POST',
    headers: { 'x-forwarded-for': '198.51.100.205' },
    body: { code: 'public class Main { public static void main(String[] a) throws Exception { Runtime.getRuntime().exec("calc"); } }' }
  });
  assert.equal(secErr.status, 400);
  assert.equal(secErr.body.phase, 'security');

  // 6. Infinite loop timeout
  const loopErr = await invokeHandler(javaRunHandler, {
    method: 'POST',
    headers: { 'x-forwarded-for': '198.51.100.206' },
    body: { code: 'public class Main { public static void main(String[] a) { while (true) {} } }' }
  });
  assert.equal(loopErr.status, 200);
  assert.equal(loopErr.body.ok, false);
  assert.equal(loopErr.body.phase, 'timeout');

  // 7. Vercel production without JAVA_RUNNER_URL -> 503
  const prevVercel = process.env.VERCEL;
  const prevRunner = process.env.JAVA_RUNNER_URL;
  process.env.VERCEL = '1';
  delete process.env.JAVA_RUNNER_URL;
  const prodRes = await invokeHandler(javaRunHandler, {
    method: 'POST',
    headers: { 'x-forwarded-for': '198.51.100.207' },
    body: { code: 'public class Main { public static void main(String[] a) {} }' }
  });
  assert.equal(prodRes.status, 503);
  assert.equal(prodRes.body.code, 'java_runtime_unavailable');
  if (prevVercel !== undefined) process.env.VERCEL = prevVercel; else delete process.env.VERCEL;
  if (prevRunner !== undefined) process.env.JAVA_RUNNER_URL = prevRunner;
});

test('POST /api/contact validates, blocks spam/duplicates/rate-limits, sends via Resend with reply_to, and handles failures truthfully', async () => {
  contactRateBuckets.clear();
  recentSubmissionHashes.clear();
  const origFetch = globalThis.fetch;
  const prevResend = process.env.RESEND_API_KEY;
  const prevFrom = process.env.RESEND_FROM_EMAIL;

  // 1. Validation & honeypot
  const emptyRes = await invokeHandler(contactHandler, { method: 'POST', headers: { 'x-forwarded-for': '198.51.100.210' }, body: { name: '', email: '', subject: '', message: '' } });
  assert.equal(emptyRes.status, 400);

  const badEmail = await invokeHandler(contactHandler, { method: 'POST', headers: { 'x-forwarded-for': '198.51.100.211' }, body: { name: 'Alex', email: 'bad', subject: 'Hi', message: 'Hello Yogesh' } });
  assert.equal(badEmail.status, 400);

  const spamRes = await invokeHandler(contactHandler, { method: 'POST', headers: { 'x-forwarded-for': '198.51.100.212' }, body: { name: 'Bot', email: 'bot@spam.com', subject: 'Buy', message: 'Spam message', website: 'http://spam.example' } });
  assert.equal(spamRes.status, 400);
  assert.equal(spamRes.body.code, 'spam_detected');

  // 2. Missing credentials -> 503 delivered: false
  delete process.env.RESEND_API_KEY;
  delete process.env.RESEND_FROM_EMAIL;
  const unconfigured = await invokeHandler(contactHandler, { method: 'POST', headers: { 'x-forwarded-for': '198.51.100.213' }, body: { name: 'Alex', email: 'alex@example.com', subject: 'Unconfigured test', message: 'Testing unconfigured delivery.' } });
  assert.equal(unconfigured.status, 503);
  assert.equal(unconfigured.body.delivered, false);
  assert.equal(unconfigured.body.code, 'email_not_configured');

  // 3. Mocked Resend success + reply_to + recipient verification
  process.env.RESEND_API_KEY = 're_test_mock_key';
  process.env.RESEND_FROM_EMAIL = 'Portfolio <onboarding@resend.dev>';
  let sentPayload = null;
  globalThis.fetch = async (_url, opts) => {
    sentPayload = JSON.parse(opts.body);
    return new Response(JSON.stringify({ id: 're_msg_123' }), { status: 200 });
  };
  const okRes = await invokeHandler(contactHandler, {
    method: 'POST',
    headers: { 'x-forwarded-for': '198.51.100.214' },
    body: { name: 'Alex', email: 'alex@company.com', subject: 'SDE Intern', message: 'Would love to connect about an SDE internship.' }
  });
  assert.equal(okRes.status, 200);
  assert.equal(okRes.body.delivered, true);
  assert.deepEqual(sentPayload.to, ['yp673179@gmail.com']);
  assert.equal(sentPayload.reply_to, 'alex@company.com');

  // 4. Duplicate submission -> 409
  const dupRes = await invokeHandler(contactHandler, {
    method: 'POST',
    headers: { 'x-forwarded-for': '198.51.100.215' },
    body: { name: 'Alex', email: 'alex@company.com', subject: 'SDE Intern', message: 'Would love to connect about an SDE internship.' }
  });
  assert.equal(dupRes.status, 409);
  assert.equal(dupRes.body.code, 'duplicate_submission');

  // 5. Provider failure -> 502 & timeout -> 504
  globalThis.fetch = async () => new Response(JSON.stringify({ message: 'Invalid domain' }), { status: 403 });
  const failRes = await invokeHandler(contactHandler, {
    method: 'POST',
    headers: { 'x-forwarded-for': '198.51.100.216' },
    body: { name: 'Alex', email: 'alex@company.com', subject: 'Fail test', message: 'Testing provider HTTP error.' }
  });
  assert.equal(failRes.status, 502);
  assert.equal(failRes.body.delivered, false);

  globalThis.fetch = async () => {
    const err = new Error('timeout');
    err.name = 'TimeoutError';
    throw err;
  };
  const timeoutRes = await invokeHandler(contactHandler, {
    method: 'POST',
    headers: { 'x-forwarded-for': '198.51.100.217' },
    body: { name: 'Alex', email: 'alex@company.com', subject: 'Timeout test', message: 'Testing timeout error handling.' }
  });
  assert.equal(timeoutRes.status, 504);
  assert.equal(timeoutRes.body.delivered, false);

  // 6. Rate limiting (5 req / 10 min)
  let got429 = false;
  for (let i = 0; i < 7; i++) {
    const r = await invokeHandler(contactHandler, {
      method: 'POST',
      headers: { 'x-forwarded-for': '198.51.100.218' },
      body: { name: 'Alex', email: 'alex@company.com', subject: `Rate ${i}`, message: `Rate limit test message ${i}` }
    });
    if (r.status === 429) { got429 = true; break; }
  }
  assert.equal(got429, true);

  globalThis.fetch = origFetch;
  if (prevResend !== undefined) process.env.RESEND_API_KEY = prevResend; else delete process.env.RESEND_API_KEY;
  if (prevFrom !== undefined) process.env.RESEND_FROM_EMAIL = prevFrom; else delete process.env.RESEND_FROM_EMAIL;
  contactRateBuckets.clear();
  recentSubmissionHashes.clear();
});
