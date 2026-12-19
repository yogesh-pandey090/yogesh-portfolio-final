/**
 * GeeksforGeeks Telemetry Module
 * Respects platform architecture — transparently notes browser CORS restrictions while linking verified profile
 */

import { PORTFOLIO_DATA } from '../config.js';

const GFG_CONFIG = PORTFOLIO_DATA.codingPlatforms.find(p => p.id === 'gfg') || {
  username: 'yp673179',
  profileUrl: 'https://www.geeksforgeeks.org/user/yp673179/'
};

export function getGFGStatus() {
  return {
    platform: "GeeksforGeeks",
    username: GFG_CONFIG.username,
    profileUrl: GFG_CONFIG.profileUrl,
    status: "PROFILE",
    source: "profile_link",
    fetchedAt: null,
    isLive: false,
    isCached: false,
    isSnapshot: false,
    isProfileOnly: true,
    statusMessage: "GFG activity verifiable directly on public profile (browser CORS restricted)",
    data: {
      platform: "GeeksforGeeks",
      focus: "Data Structures & Java Problem Sets",
      status: "Verified Profile"
    }
  };
}
