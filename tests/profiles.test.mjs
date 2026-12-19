import test from 'node:test';
import assert from 'node:assert/strict';

import { PORTFOLIO_DATA } from '../js/config.js';
import {
  detectSpeechLanguage,
  normalizeSpeechText,
  selectBestVoice,
  chunkSpeechText,
  getSpeechProsody
} from '../js/modules/ai-speech.js';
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

test('Multilingual speech detection, Hinglish/DSA normalization, chunking, and voice fallback', () => {
  // 1. English paragraph
  const enPara = 'Yogesh built full-stack applications using Java, Python, and MySQL with clean architecture.';
  assert.equal(detectSpeechLanguage(enPara), 'en');

  // 2. Roman Hinglish paragraph (Hindi + English mixed)
  const hinglishPara = 'Dekho bhai, HashMap mein lookup O(1) hota hai, lekin agar collision zyada ho toh complexity O(n) ho sakti hai.';
  assert.equal(detectSpeechLanguage(hinglishPara), 'hinglish');
  const normHinglish = normalizeSpeechText(hinglishPara, 'hinglish');
  assert.ok(normHinglish.includes('Hash Map'), 'Should normalize Java HashMap term');
  assert.ok(normHinglish.includes('O of 1'), 'Should normalize O(1)');
  assert.ok(normHinglish.includes('O of n'), 'Should normalize O(n)');
  assert.ok(normHinglish.includes('daykho') && normHinglish.includes('hay') && normHinglish.includes('laykin'),
    'Should phonetically normalize Roman Hinglish words');

  // 3. Hindi words written in Roman script
  const romanHindi = 'Namaste aap kaise ho, aaj hum naya topic samjhenge.';
  assert.equal(detectSpeechLanguage(romanHindi), 'hinglish');

  // 4. Java/DSA technical explanations
  const dsaText = 'In Java, ArrayList uses dynamic resizing while LinkedList uses doubly-linked nodes; NullPointerException occurs when dereferencing null. Time complexity: O(n log n) vs O(n^2).';
  const normDsa = normalizeSpeechText(dsaText, 'en');
  assert.ok(normDsa.includes('Array List') && normDsa.includes('Linked List'));
  assert.ok(normDsa.includes('Null Pointer Exception'));
  assert.ok(normDsa.includes('O of n log n') && normDsa.includes('O of n squared'));

  // 5. Long response with punctuation and code blocks
  const longResp = [
    'First, initialize the HashMap and iterate through the array carefully.',
    '```java\nMap<Integer, Integer> map = new HashMap<>();\n```',
    'Second, check if the complement exists in the map; if it does, return the pair of indices immediately.',
    'Third, always verify edge cases such as empty arrays, duplicate elements, and negative numbers before submitting.'
  ].join(' ');
  const chunks = chunkSpeechText(longResp, 'en', 160);
  assert.ok(chunks.length >= 2, 'Long response should be split into manageable chunks');
  assert.ok(chunks.every(c => c.text.length <= 160), 'Each chunk should respect maxChars');
  assert.ok(chunks.some(c => c.text.includes('code snippet omitted')), 'Code block should be omitted cleanly');
  assert.ok(!chunks.some(c => c.text.includes('new HashMap')), 'Raw code should not be spoken');

  // 6. Voice selection & fallback (including external-service detection)
  const mockVoices = [
    { name: 'Microsoft David Desktop - English (United States)', lang: 'en-US', localService: true, default: true },
    { name: 'Microsoft Heera - English (India)', lang: 'en-IN', localService: true, default: false },
    { name: 'Google हिन्दी', lang: 'hi-IN', localService: false, default: false }
  ];
  const hinglishPick = selectBestVoice(mockVoices, 'hinglish');
  assert.equal(hinglishPick.voice.lang, 'en-IN', 'Hinglish should prefer en-IN to handle mixed English+Hindi smoothly');
  assert.equal(hinglishPick.usesExternalService, false);

  const hiPick = selectBestVoice(mockVoices, 'hi');
  assert.equal(hiPick.voice.lang, 'hi-IN');
  assert.equal(hiPick.usesExternalService, true, 'Must accurately flag cloud/external browser voices');

  // Fallback when no hi-IN voice is installed (matches this Windows host)
  const windowsOnlyVoices = mockVoices.filter(v => v.lang !== 'hi-IN');
  const hiFallback = selectBestVoice(windowsOnlyVoices, 'hi');
  assert.equal(hiFallback.voice.lang, 'en-IN', 'Should fall back to en-IN when hi-IN is unavailable');

  // Fallback when getVoices() returns empty
  const emptyFallback = selectBestVoice([], 'hinglish');
  assert.equal(emptyFallback.voice, null);
  assert.equal(emptyFallback.langTag, 'en-IN');

  const prosody = getSpeechProsody('hinglish');
  assert.ok(prosody.rate > 0.8 && prosody.rate <= 1.0);
});
