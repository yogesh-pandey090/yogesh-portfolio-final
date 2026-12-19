/**
 * GitHub Live API Integration Module
 * Fetches real user profile, repositories, and activity for `yogesh-pandey090`
 * Implements localStorage caching with Stale-While-Revalidate (SWR) pattern
 * Normalized Telemetry Schema & Rate-Limit Resilience
 */

import { PORTFOLIO_DATA } from '../config.js';

const GH_CONFIG = PORTFOLIO_DATA.codingPlatforms.find(p => p.id === 'github') || {
  username: 'yogesh-pandey090',
  profileUrl: 'https://github.com/yogesh-pandey090'
};

const GITHUB_USERNAME = GH_CONFIG.username;
const CACHE_KEY_USER = 'yr_gh_user_v2';
const CACHE_KEY_REPOS = 'yr_gh_repos_v2';
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes TTL

export async function fetchGitHubData(forceRefresh = false) {
  const cachedUser = getCached(CACHE_KEY_USER);
  const cachedRepos = getCached(CACHE_KEY_REPOS);

  if (!forceRefresh && cachedUser && cachedRepos) {
    refreshGitHubInBackground();
    return {
      platform: "GitHub",
      username: GITHUB_USERNAME,
      profileUrl: GH_CONFIG.profileUrl,
      status: "CACHED",
      source: "cache",
      fetchedAt: new Date(cachedUser.timestamp),
      isLive: false,
      isCached: true,
      isSnapshot: false,
      isProfileOnly: false,
      user: cachedUser.data,
      repos: cachedRepos.data,
      fromCache: true,
      lastUpdated: new Date(cachedUser.timestamp),
      data: {
        publicRepos: cachedUser.data.public_repos || 22,
        followers: cachedUser.data.followers || 1,
        repos: cachedRepos.data
      }
    };
  }

  try {
    const [userRes, reposRes] = await Promise.all([
      fetch(`https://api.github.com/users/${GITHUB_USERNAME}`, { signal: AbortSignal.timeout(4500) }),
      fetch(`https://api.github.com/users/${GITHUB_USERNAME}/repos?sort=updated&per_page=12`, { signal: AbortSignal.timeout(4500) })
    ]);

    if (userRes.status === 403 || userRes.status === 429) {
      console.warn('[GitHub API] Unauthenticated rate limit reached (60 req/hr). Serving cached or verified snapshot.');
      throw new Error(`GitHub rate limit exceeded (status ${userRes.status})`);
    }

    if (!userRes.ok) throw new Error(`GitHub User API returned status ${userRes.status}`);
    
    const userData = await userRes.json();
    let reposData = [];
    if (reposRes.ok) {
      try {
        reposData = await reposRes.json();
      } catch (e) {
        reposData = [];
      }
    }

    // Validate payload integrity before storing
    if (userData && typeof userData.public_repos === 'number') {
      setCached(CACHE_KEY_USER, userData);
      setCached(CACHE_KEY_REPOS, reposData);

      return {
        platform: "GitHub",
        username: GITHUB_USERNAME,
        profileUrl: GH_CONFIG.profileUrl,
        status: "LIVE",
        source: "api",
        fetchedAt: new Date(),
        isLive: true,
        isCached: false,
        isSnapshot: false,
        isProfileOnly: false,
        user: userData,
        repos: reposData,
        fromCache: false,
        lastUpdated: new Date(),
        data: {
          publicRepos: userData.public_repos,
          followers: userData.followers,
          repos: reposData
        }
      };
    }
  } catch (error) {
    console.warn('[GitHub API] Live fetch notice:', error.message);
  }

  // If live fetch fails, check if we have any prior cached response
  if (cachedUser) {
    return {
      platform: "GitHub",
      username: GITHUB_USERNAME,
      profileUrl: GH_CONFIG.profileUrl,
      status: "CACHED",
      source: "cache",
      fetchedAt: new Date(cachedUser.timestamp),
      isLive: false,
      isCached: true,
      isSnapshot: false,
      isProfileOnly: false,
      user: cachedUser.data,
      repos: cachedRepos ? cachedRepos.data : [],
      fromCache: true,
      isFallback: false,
      lastUpdated: new Date(cachedUser.timestamp),
      data: {
        publicRepos: cachedUser.data.public_repos || 22,
        followers: cachedUser.data.followers || 1,
        repos: cachedRepos ? cachedRepos.data : []
      }
    };
  }

  // Truthful verified baseline snapshot from public repository record
  const verifiedBaselineUser = {
    login: GITHUB_USERNAME,
    name: "Yogesh Raj",
    bio: "Software Engineer & AI/ML Developer",
    public_repos: 22,
    followers: 1,
    following: 0,
    avatar_url: "https://avatars.githubusercontent.com/u/199136903?v=4"
  };

  const verifiedBaselineRepos = [
    { name: "ai-resume-analyzer", description: "AI-powered Resume Analyzer evaluating resumes for ATS compatibility", language: "Python", stargazers_count: 0, html_url: "https://github.com/yogesh-pandey090/ai-resume-analyzer" },
    { name: "student-productivity-manager", description: "Web-based Student Productivity Manager with MySQL persistence", language: "Python", stargazers_count: 0, html_url: "https://github.com/yogesh-pandey090/student-productivity-manager" },
    { name: "The-Cozy-Corner", description: "Modern coffee shop platform with responsive UI", language: "HTML", stargazers_count: 0, html_url: "https://github.com/yogesh-pandey090/The-Cozy-Corner" },
    { name: "weather-project", description: "Weather application with Flask backend and weather APIs", language: "Python", stargazers_count: 0, html_url: "https://github.com/yogesh-pandey090/weather-project" }
  ];

  return {
    platform: "GitHub",
    username: GITHUB_USERNAME,
    profileUrl: GH_CONFIG.profileUrl,
    status: "SNAPSHOT",
    source: "snapshot",
    fetchedAt: null,
    isLive: false,
    isCached: false,
    isSnapshot: true,
    isProfileOnly: false,
    user: verifiedBaselineUser,
    repos: verifiedBaselineRepos,
    fromCache: false,
    isFallback: true,
    lastUpdated: null,
    data: {
      publicRepos: 22,
      followers: 1,
      repos: verifiedBaselineRepos
    }
  };
}

async function refreshGitHubInBackground() {
  try {
    const userRes = await fetch(`https://api.github.com/users/${GITHUB_USERNAME}`, { signal: AbortSignal.timeout(4000) });
    if (userRes.ok) {
      const data = await userRes.json();
      if (data && typeof data.public_repos === 'number') {
        setCached(CACHE_KEY_USER, data);
      }
    }
  } catch (e) {
    // Silent background refresh
  }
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
    localStorage.setItem(key, JSON.stringify({
      data,
      timestamp: Date.now()
    }));
  } catch (e) {
    // Storage quota exceeded or disabled
  }
}
