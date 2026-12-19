/**
 * Historical Platform Snapshots & Date-Range Comparisons (/api/snapshots)
 *
 * Computes real progress deltas strictly from persisted server-side snapshots.
 * Never fabricates older history if tracking started today.
 */

import { readSnapshotsStore } from './sync.js';

function findBaselineBefore(snapshots, daysAgo) {
  if (snapshots.length < 2) return null;
  const cutoff = Date.now() - daysAgo * 86400000;
  // Find closest snapshot at or before cutoff
  for (let i = snapshots.length - 2; i >= 0; i--) {
    if (new Date(snapshots[i].timestamp).getTime() <= cutoff) {
      return snapshots[i];
    }
  }
  return snapshots[0];
}

function diffNum(curr, prev) {
  if (typeof curr === 'number' && typeof prev === 'number') {
    return curr - prev;
  }
  return null;
}

function computeDelta(latest, baseline) {
  if (!latest || !baseline || latest.date === baseline.date) return null;
  return {
    comparedToDate: baseline.date,
    leetcodeSolvedDelta: diffNum(latest.platforms?.leetcode?.totalSolved, baseline.platforms?.leetcode?.totalSolved),
    githubReposDelta: diffNum(latest.platforms?.github?.publicRepos, baseline.platforms?.github?.publicRepos),
    codeforcesRatingDelta: diffNum(latest.platforms?.codeforces?.rating, baseline.platforms?.codeforces?.rating)
  };
}

export default async function handler(req, res) {
  if ((req.method || 'GET').toUpperCase() !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { snapshots, storage } = await readSnapshotsStore();
  const latest = snapshots[snapshots.length - 1] || null;
  const earliest = snapshots[0] || null;

  return res.status(200).json({
    storage,
    totalSnapshots: snapshots.length,
    trackingStartedAt: earliest?.date || null,
    latest,
    history: snapshots.slice(-30),
    comparisons: {
      weekly: computeDelta(latest, findBaselineBefore(snapshots, 7)),
      monthly: computeDelta(latest, findBaselineBefore(snapshots, 30)),
      sinceStart: computeDelta(latest, earliest)
    }
  });
}
