/**
 * Codolio Public Profile Client Module (js/api/codolio.js)
 * Fetches /api/codolio with 15-minute localStorage cache and honest unavailable states.
 */

import { PORTFOLIO_DATA } from '../config.js';

const CACHE_KEY_CODOLIO = 'yr_codolio_v2';
const CACHE_TTL_MS = 15 * 60 * 1000;

export async function fetchCodolioData(forceRefresh = false) {
  const configuredUrl = PORTFOLIO_DATA.socials?.codolio || '';

  if (!forceRefresh) {
    try {
      const raw = localStorage.getItem(CACHE_KEY_CODOLIO);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.timestamp && Date.now() - parsed.timestamp < CACHE_TTL_MS) {
          return { ...parsed.data, status: parsed.data.profileUrl ? 'CACHED' : 'AWAITING_PROFILE', fromCache: true };
        }
      }
    } catch {}
  }

  try {
    const query = configuredUrl ? `?url=${encodeURIComponent(configuredUrl)}` : '';
    const res = await fetch(`/api/codolio${query}`, { signal: AbortSignal.timeout(5000) });
    if (res.ok) {
      const data = await res.json();
      try {
        localStorage.setItem(CACHE_KEY_CODOLIO, JSON.stringify({ data, timestamp: Date.now() }));
      } catch {}
      return { ...data, fromCache: false };
    }
  } catch {}

  return {
    status: configuredUrl ? 'UNAVAILABLE' : 'AWAITING_PROFILE',
    officialApiAvailable: false,
    profileUrl: configuredUrl || null,
    message: configuredUrl
      ? 'Codolio public check unavailable in offline/static mode. Direct profile link preserved.'
      : 'Awaiting your public Codolio profile URL. No official Codolio public REST API exists; unavailable metrics will not be invented.',
    metrics: {
      totalDsaSolved: null,
      platformStats: null,
      difficultyBreakdown: null,
      contestRatings: null,
      githubStats: null,
      cScore: null,
      activity: null
    },
    lastSyncedAt: null
  };
}
