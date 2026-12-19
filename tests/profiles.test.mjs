import test from 'node:test';
import assert from 'node:assert/strict';

import { PORTFOLIO_DATA } from '../js/config.js';
import codolioHandler from '../api/codolio.js';
import codeforcesHandler from '../api/codeforces.js';
import leetcodeHandler from '../api/leetcode.js';

function invokeHandler(handler, query = {}) {
  return new Promise(async (resolve) => {
    let statusCode = 200;
    const res = {
      status(c) { statusCode = c; return this; },
      json(b) { resolve({ status: statusCode, body: b }); }
    };
    await handler({ method: 'GET', query, headers: {} }, res);
  });
}

test('PORTFOLIO_DATA preserves all 7 coding platform links without invalid URLs', () => {
  const required = ['github', 'leetcode', 'codechef', 'codeforces', 'hackerrank', 'gfg', 'codolio'];
  for (const key of required) {
    assert.ok(PORTFOLIO_DATA.socials[key]?.startsWith('https://'), `Missing https URL for ${key}`);
  }
  assert.ok(PORTFOLIO_DATA.socials.codolio.includes('Yogeshhh'));
  assert.ok(PORTFOLIO_DATA.socials.codeforces.includes('Yogesh_Pandey'));
  assert.ok(PORTFOLIO_DATA.socials.leetcode.includes('Yogesh_090'));
});

test('/api/codolio validates URL, parses public metadata, and never invents metrics', async () => {
  const badHost = await invokeHandler(codolioHandler, { url: 'https://evil.example.com/u' });
  assert.equal(badHost.status, 400);

  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(
    '<meta property="og:title" content="Yogeshhh | Codolio" />',
    { status: 200 }
  );
  const ok = await invokeHandler(codolioHandler, { url: 'https://codolio.com/profile/Yogeshhh' });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.status, 'PROFILE_ONLY');
  assert.equal(ok.body.officialApiAvailable, false);
  assert.equal(ok.body.metrics.totalDsaSolved, null);
  assert.equal(ok.body.metrics.cScore, null);

  globalThis.fetch = async () => { throw new Error('network error'); };
  const fail = await invokeHandler(codolioHandler, { url: 'https://codolio.com/profile/Yogeshhh' });
  assert.equal(fail.status, 200);
  assert.equal(fail.body.status, 'UNAVAILABLE');

  globalThis.fetch = origFetch;
});

test('/api/codeforces handles live OK response and failure state', async () => {
  const origFetch = globalThis.fetch;

  globalThis.fetch = async (url) => {
    if (String(url).includes('user.info')) {
      return new Response(JSON.stringify({ status: 'OK', result: [{ handle: 'Yogesh_Pandey', rating: 1050, maxRating: 1100, rank: 'newbie' }] }), { status: 200 });
    }
    return new Response(JSON.stringify({ status: 'OK', result: [] }), { status: 200 });
  };

  const ok = await invokeHandler(codeforcesHandler, { handle: 'Yogesh_Pandey' });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.status, 'LIVE');
  assert.equal(ok.body.rating, 1050);

  globalThis.fetch = async () => { throw new Error('timeout'); };
  const fail = await invokeHandler(codeforcesHandler, { handle: 'Yogesh_Pandey' });
  assert.equal(fail.status, 200);
  assert.equal(fail.body.status, 'UNAVAILABLE');

  globalThis.fetch = origFetch;
});

test('/api/leetcode returns GraphQL payload, non-200 error, or 504 on timeout', async () => {
  const origFetch = globalThis.fetch;

  globalThis.fetch = async () => new Response(JSON.stringify({ data: { matchedUser: { username: 'Yogesh_090' } } }), { status: 200 });
  const ok = await invokeHandler(leetcodeHandler, { username: 'Yogesh_090' });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.data.matchedUser.username, 'Yogesh_090');

  globalThis.fetch = async () => new Response('Bad Gateway', { status: 502 });
  const non200 = await invokeHandler(leetcodeHandler, { username: 'Yogesh_090' });
  assert.equal(non200.status, 502);

  globalThis.fetch = async () => {
    const err = new Error('The operation was aborted due to timeout');
    err.name = 'TimeoutError';
    throw err;
  };
  const timeout = await invokeHandler(leetcodeHandler, { username: 'Yogesh_090' });
  assert.equal(timeout.status, 504);

  globalThis.fetch = origFetch;
});
