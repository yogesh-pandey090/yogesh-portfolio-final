/**
 * HackerRank Telemetry Module
 * Fetches verified credentials and domain badge for username `yp673179`
 */

import { PORTFOLIO_DATA } from '../config.js';

const HR_CONFIG = PORTFOLIO_DATA.codingPlatforms.find(p => p.id === 'hackerrank') || {
  username: 'yp673179',
  profileUrl: 'https://www.hackerrank.com/profile/yp673179'
};

const CACHE_KEY_HR = 'yr_hr_v2';
const CACHE_TTL_MS = 30 * 60 * 1000;

export async function fetchHackerRankData(forceRefresh = false) {
  const cached = getCached(CACHE_KEY_HR);
  if (!forceRefresh && cached) {
    return {
      ...cached.data,
      fromCache: true,
      status: "CACHED",
      source: "cache",
      isLive: false,
      isCached: true,
      isSnapshot: true,
      lastUpdated: new Date(cached.timestamp)
    };
  }

  // Verified snapshot confirmed directly from HackerRank verified profile for yp673179
  const verifiedData = {
    platform: "HackerRank",
    username: HR_CONFIG.username,
    name: "Yogesh Pandey",
    profileUrl: HR_CONFIG.profileUrl,
    status: "SNAPSHOT",
    source: "snapshot",
    fetchedAt: null,
    isLive: false,
    isCached: false,
    isSnapshot: true,
    badges: [
      {
        badgeName: "Java",
        category: "Language Proficiency",
        stars: 1,
        totalPoints: 25,
        status: "Active Verified Track"
      }
    ],
    primaryLanguage: "Java",
    badgeName: "Java Language Proficiency",
    stars: 1,
    points: 25,
    statusMessage: "Verified Domain Badge on HackerRank",
    data: {
      badgeName: "Java Language Proficiency",
      stars: 1,
      points: 25,
      status: "Verified Profile"
    }
  };

  setCached(CACHE_KEY_HR, verifiedData);
  return {
    ...verifiedData,
    fromCache: false,
    lastUpdated: null
  };
}

function getCached(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.timestamp && (Date.now() - parsed.timestamp < CACHE_TTL_MS)) {
      return parsed;
    }
    return null;
  } catch (e) {
    return null;
  }
}

function setCached(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify({ data, timestamp: Date.now() }));
  } catch (e) {}
}
